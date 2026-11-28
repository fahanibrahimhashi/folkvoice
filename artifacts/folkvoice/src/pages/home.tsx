import { useCallback, useEffect, useRef, useState } from 'react';
import { useSynthesizeSpeech, useTranscribeAudio } from '@workspace/api-client-react';
import type { StoryResult, TaleSuggestion } from '@workspace/api-client-react';
import { StorytellerPanel, useStorytellerQuery } from '@/components/storyteller-panel';
import { StoryVideo } from '@/components/story-video';
import { ErrorNote, NoMatch, OriginTag, tidy } from '@/components/tale-result';
import { TalePlayer } from '@/components/tale-player';
import { KeptTales } from '@/components/kept-tales';
import { peekSavedVideoJob, useStoryVideo } from '@/hooks/use-story-video';
import { FolktaleError, useFolktale } from '@/hooks/use-folktale';
import { readSavedStory, writeSavedStory } from '@/lib/story-session';
import { keepTale, readKeptTales, type KeptTale } from '@/lib/tale-archive';
import { Mic, Square, Feather } from 'lucide-react';

const MAX_SECONDS = 120;
const MAX_BYTES = 20 * 1024 * 1024;
const MAX_CHARS = 5000;
const MIME_CANDIDATES = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'];

type Phase = 'idle' | 'requesting' | 'recording' | 'transcribing' | 'finding' | 'writing' | 'voicing' | 'done';
type Speech = { url: string; voiceName: string };
type Meta = { transcript: string; lang: string | null; source: 'voice' | 'typed' };
/** Which step failed, so the retry repeats exactly that step. */
type Failure = 'record' | 'transcribe' | 'lookup' | 'voice';

function fmt(s: number) {
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function safeRead(): { tales: KeptTale[]; failed: boolean } {
  try { return { tales: readKeptTales(), failed: false }; } catch (e) { console.warn('Archive read failed', e); return { tales: [], failed: true }; }
}

export default function Home() {
  const transcribe = useTranscribeAudio();
  const synth = useSynthesizeSpeech();
  const transcribeRef = useRef(transcribe.mutateAsync);
  transcribeRef.current = transcribe.mutateAsync;
  const synthRef = useRef(synth.mutateAsync);
  synthRef.current = synth.mutateAsync;
  const folktale = useFolktale();
  const runFolktaleRef = useRef(folktale.run);
  runFolktaleRef.current = folktale.run;

  const storyteller = useStorytellerQuery();
  const photoUrl = storyteller.data?.photoUrl ?? null;
  const photoRef = useRef(photoUrl);
  photoRef.current = photoUrl;
  const { video, start: startVideo, checkAgain, reset: resetVideo, active: videoActive } = useStoryVideo();
  const startVideoRef = useRef(startVideo);
  startVideoRef.current = startVideo;

  const [restored] = useState(() => peekSavedVideoJob());
  const [saved] = useState(() => readSavedStory());
  const [phase, setPhase] = useState<Phase>(restored || saved ? 'done' : 'idle');
  const [failure, setFailure] = useState<Failure | null>(null);
  const [transcript, setTranscript] = useState<string | null>(saved?.transcript ?? null);
  const [lang, setLang] = useState<string | null>(saved?.lang ?? null);
  const [source, setSource] = useState<'voice' | 'typed' | null>(saved?.source ?? null);
  const [story, setStory] = useState<StoryResult | null>(saved?.story ?? null);
  const [speech, setSpeech] = useState<Speech | null>(
    restored ? { url: restored.audioUrl, voiceName: restored.voiceName } : saved?.speech ?? null,
  );
  const [seconds, setSeconds] = useState(0);
  const [typed, setTyped] = useState('');

  const [archive, setArchive] = useState(safeRead);
  const [replay, setReplay] = useState<KeptTale | null>(() =>
    restored ? null : archive.tales.find(t => t.audioUrl === saved?.speech?.url) ?? null,
  );
  const [keepFailed, setKeepFailed] = useState<KeptTale | null>(null);

  const recRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const bytesRef = useRef(0);
  const tickRef = useRef<number | null>(null);
  const mountedRef = useRef(true);
  const runRef = useRef(0);
  const savedRef = useRef(saved);
  const lastBlobRef = useRef<Blob | null>(null);
  const lastTaleChoiceRef = useRef<string | undefined>(undefined);
  const keptIdRef = useRef<string | null>(null);

  const lookingUp = phase === 'finding' || phase === 'writing';
  const busy = phase === 'requesting' || phase === 'transcribing' || lookingUp || phase === 'voicing' || videoActive;
  const locked = busy || phase === 'recording';

  const progressText =
    phase === 'requesting' || phase === 'recording' || phase === 'transcribing' ? 'Listening…'
      : phase === 'finding' ? 'Finding your tale…'
        : phase === 'writing' ? 'Writing it down…'
          : phase === 'voicing' ? 'Finding a voice…'
            : videoActive ? 'Bringing it to life…'
              : replay ? 'From your tales kept.'
                : phase === 'done' && speech ? (video.status === 'completed' ? 'Here it is.' : "Here's the voice.")
                  : failure ? '' : 'Ready when you are.';

  const stopTracks = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (tickRef.current) window.clearInterval(tickRef.current);
    tickRef.current = null;
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      const r = recRef.current;
      if (r && r.state !== 'inactive') {
        r.onstop = null;
        try { r.stop(); } catch { /* ignore */ }
      }
      stopTracks();
    };
  }, [stopTracks]);

  const live = (id: number) => mountedRef.current && id === runRef.current;

  /** One paid TTS call for a verified script. Never retried automatically. */
  const narrate = useCallback(async (script: string, id: number) => {
    setPhase('voicing');
    setFailure(null);
    setSpeech(null);
    try {
      const res = await synthRef.current({ data: { text: script } });
      if (!live(id)) return;
      const sp = { url: res.url, voiceName: res.voiceName };
      setSpeech(sp);
      setPhase('done');
      if (savedRef.current) {
        savedRef.current = { ...savedRef.current, speech: sp };
        writeSavedStory(savedRef.current);
      }
      if (photoRef.current) void startVideoRef.current(res.url, res.voiceName);
    } catch (e) {
      if (!live(id)) return;
      console.warn('Narration failed', e);
      setPhase('done');
      setFailure('voice');
    }
  }, []);

  /** Find a documented tale, then narrate its script, never the raw description. */
  const findAndTell = useCallback(async (meta: Meta, selectedTaleId?: string) => {
    lastTaleChoiceRef.current = selectedTaleId;
    const id = ++runRef.current;
    setPhase('finding');
    setStory(null);
    setFailure(null);
    setSpeech(null);
    savedRef.current = null;
    writeSavedStory(null);
    let result: StoryResult;
    try {
      result = await runFolktaleRef.current(
        selectedTaleId ? { transcript: meta.transcript, selectedTaleId } : { transcript: meta.transcript },
        (p) => {
          if (!live(id)) return;
          setPhase(p.phase === 'writing' ? 'writing' : 'finding');
        },
      );
    } catch (e) {
      if ((e instanceof FolktaleError && e.aborted) || !live(id)) return;
      console.warn('Lookup failed', e);
      setPhase('idle');
      setFailure('lookup');
      return;
    }
    if (!live(id)) return;
    const script = (result.script ?? '').trim();
    if (result.status === 'matched' && result.title && script) {
      setStory(result);
      savedRef.current = { ...meta, story: result, speech: null };
      writeSavedStory(savedRef.current);
      await narrate(script, id);
      return;
    }
    if (result.status === 'no_match') {
      setStory(result);
      setPhase('done');
      return;
    }
    setPhase('idle');
    setFailure('lookup');
  }, [narrate]);

  const handleBlob = useCallback(async (blob: Blob) => {
    if (blob.size === 0 || blob.size > MAX_BYTES) {
      lastBlobRef.current = null;
      setPhase('idle');
      setFailure('record');
      return;
    }
    lastBlobRef.current = blob;
    const id = runRef.current;
    setFailure(null);
    setPhase('transcribing');
    try {
      const res = await transcribeRef.current({ data: { audio: blob } });
      if (!live(id)) return;
      const text = (res.text ?? '').trim();
      if (!text) {
        // Nothing heard: re-sending the same audio would not help.
        lastBlobRef.current = null;
        setPhase('idle');
        setFailure('record');
        return;
      }
      const meta: Meta = { transcript: text, lang: res.languageCode || null, source: 'voice' };
      setTranscript(text);
      setLang(meta.lang);
      setSource('voice');
      await findAndTell(meta);
    } catch (e) {
      if (!live(id)) return;
      console.warn('Transcription failed', e);
      setPhase('idle');
      setFailure('transcribe');
    }
  }, [findAndTell]);

  const resetOutputs = () => {
    runRef.current++;
    folktale.abort();
    resetVideo();
    savedRef.current = null;
    writeSavedStory(null);
    keptIdRef.current = null;
    lastTaleChoiceRef.current = undefined;
    setFailure(null);
    setKeepFailed(null);
    setTranscript(null);
    setLang(null);
    setSpeech(null);
    setStory(null);
    setSource(null);
    setReplay(null);
  };

  const startRecording = async () => {
    resetOutputs();
    lastBlobRef.current = null;
    if (typeof window === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setFailure('record');
      return;
    }
    setPhase('requesting');
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (e) {
      if (!mountedRef.current) return;
      console.warn('Microphone unavailable', e);
      setPhase('idle');
      setFailure('record');
      return;
    }
    if (!mountedRef.current) { stream.getTracks().forEach((t) => t.stop()); return; }
    streamRef.current = stream;
    const mime = MIME_CANDIDATES.find((m) => MediaRecorder.isTypeSupported?.(m));
    let rec: MediaRecorder;
    try {
      rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
    } catch {
      stopTracks();
      setPhase('idle');
      setFailure('record');
      return;
    }
    recRef.current = rec;
    chunksRef.current = [];
    bytesRef.current = 0;
    rec.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        chunksRef.current.push(ev.data);
        bytesRef.current += ev.data.size;
        if (bytesRef.current >= MAX_BYTES && rec.state === 'recording') rec.stop();
      }
    };
    rec.onerror = () => {
      stopTracks();
      rec.onstop = null;
      if (!mountedRef.current) return;
      setPhase('idle');
      setFailure('record');
    };
    rec.onstop = () => {
      stopTracks();
      if (!mountedRef.current) return;
      const blob = new Blob(chunksRef.current, { type: rec.mimeType || mime || 'audio/webm' });
      chunksRef.current = [];
      void handleBlob(blob);
    };
    try {
      rec.start(1000);
    } catch {
      rec.onstop = null;
      stopTracks();
      setPhase('idle');
      setFailure('record');
      return;
    }
    setSeconds(0);
    setPhase('recording');
    const started = Date.now();
    tickRef.current = window.setInterval(() => {
      const s = Math.floor((Date.now() - started) / 1000);
      setSeconds(s);
      if (s >= MAX_SECONDS && rec.state === 'recording') rec.stop();
    }, 250);
  };

  const stopRecording = () => {
    const r = recRef.current;
    if (r && r.state !== 'inactive') r.stop();
  };

  const submitTyped = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = typed.trim();
    if (!text || locked) return;
    resetOutputs();
    lastBlobRef.current = null;
    setTranscript(text);
    setSource('typed');
    await findAndTell({ transcript: text, lang: null, source: 'typed' });
  };

  const currentMeta = (): Meta | null => (transcript && source ? { transcript, lang, source } : null);

  const pickSuggestion = (s: TaleSuggestion) => {
    const m = currentMeta();
    if (!m || locked) return;
    resetVideo();
    void findAndTell(m, s.id);
  };

  const describeAgain = () => {
    if (locked) return;
    if (transcript && !typed.trim()) setTyped(transcript);
    window.setTimeout(() => document.getElementById('typed')?.focus(), 0);
  };

  const matched = story?.status === 'matched' && !!story.script && !!story.title ? story : null;
  const noMatch = story?.status === 'no_match' ? story : null;

  const retry = () => {
    if (locked || !failure) return;
    if (failure === 'record') { void startRecording(); return; }
    if (failure === 'transcribe') {
      const b = lastBlobRef.current;
      if (b) void handleBlob(b); else void startRecording();
      return;
    }
    if (failure === 'lookup') {
      const m = currentMeta();
      if (m) { resetVideo(); void findAndTell(m, lastTaleChoiceRef.current); } else setFailure(null);
      return;
    }
    if (failure === 'voice' && matched?.script) {
      const id = ++runRef.current;
      void narrate(matched.script.trim(), id);
    }
  };

  // Archive: only a finished video for the matched tale whose audio this job was made from.
  const persist = useCallback((entry: KeptTale) => {
    try {
      const list = keepTale(entry);
      setArchive({ tales: list, failed: false });
      setKeepFailed(null);
    } catch (e) {
      console.warn('Could not keep tale', e);
      setKeepFailed(entry);
    }
  }, []);

  const mTitle = matched?.title ?? null;
  const mOrigin = matched?.origin ?? null;
  const mScript = matched?.script ?? null;
  const spUrl = speech?.url ?? null;
  const spVoice = speech?.voiceName ?? null;
  useEffect(() => {
    if (video.status !== 'completed' || !video.videoUrl || !mTitle || !mScript || !spUrl || !spVoice) return;
    if (video.audioUrl && video.audioUrl !== spUrl) return;
    const id = video.jobId ?? video.videoUrl;
    if (keptIdRef.current === id) return;
    keptIdRef.current = id;
    persist({
      id, title: mTitle, origin: mOrigin ?? '', script: mScript, videoUrl: video.videoUrl,
      audioUrl: spUrl, voiceName: spVoice, thumbnailUrl: photoRef.current, keptAt: Date.now(),
    });
  }, [video.status, video.videoUrl, video.jobId, video.audioUrl, mTitle, mOrigin, mScript, spUrl, spVoice, persist]);

  const tellAnother = () => {
    if (locked) return;
    resetOutputs();
    lastBlobRef.current = null;
    setPhase('idle');
    setTyped('');
    setSeconds(0);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const pickKept = (t: KeptTale) => {
    if (locked) return;
    document.querySelectorAll('audio,video').forEach((m) => (m as HTMLMediaElement).pause());
    setReplay(t);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const waiting = !!matched && !replay && (phase === 'voicing' || videoActive || (failure === 'voice' && !speech));
  const resultReady = !replay && phase === 'done' && !!speech && !videoActive;
  const showingResult = !!replay || resultReady;

  useEffect(() => {
    if (waiting || showingResult) window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [waiting, showingResult]);

  return (
    <main className="min-h-[100dvh] flex justify-center px-0 sm:px-6 sm:py-10">
      <div className="relative w-full max-w-[440px] sm:rounded-[2.25rem] sm:border sm:border-card-border bg-card/80 sm:shadow-[0_30px_80px_-30px_hsl(228_38%_16%/0.35)] overflow-hidden">
        <Header compact={showingResult || waiting} />

        {!showingResult && !waiting && <section className="px-6 pt-2 pb-8 flex flex-col items-center text-center fv-rise" style={{ animationDelay: '80ms' }}>
          <RecordButton phase={phase} disabled={busy} onClick={() => (phase === 'recording' ? stopRecording() : void startRecording())} seconds={seconds} />
          <p className="mt-5 font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground" data-testid="text-timer">
            {phase === 'recording' ? `${fmt(seconds)} / ${fmt(MAX_SECONDS)}` : 'Up to two minutes'}
          </p>
          <p role="status" aria-live="polite" className="mt-2 min-h-[1.5rem] font-serif italic text-[17px] text-secondary" data-testid="status-progress">
            {progressText}
          </p>
          {busy && <ProgressDots />}
        </section>}

        {failure && !replay && (
          <ErrorNote onRetry={retry} disabled={locked} retryTestId={`button-retry-${failure}`} />
        )}

        {replay && (
          <TalePlayer key={replay.id} title={replay.title} origin={replay.origin} script={replay.script}
            videoUrl={replay.videoUrl} audioUrl={replay.audioUrl} voiceName={replay.voiceName} poster={replay.thumbnailUrl}
            onTellAnother={tellAnother} tellDisabled={locked} />
        )}

        {waiting && matched && (
          <section className="mx-6 mb-6 fv-rise" data-testid="script-wait">
            {busy && <p role="status" aria-live="polite" className="mb-4 font-serif italic text-secondary" data-testid="status-progress">{progressText}</p>}
            <h2 className="font-serif text-[1.6rem] leading-[1.1] tracking-tight text-secondary" data-testid="text-tale-title">{tidy(matched.title)}</h2>
            <div className="mt-2 flex items-center gap-3">
              <OriginTag origin={matched.origin} />
              {failure !== 'voice' && <span className="font-serif italic text-[14px] text-muted-foreground" data-testid="text-wait-note">About a minute.</span>}
            </div>
            <p className="mt-4 rounded-2xl bg-background/70 border border-card-border px-5 py-4 font-serif text-[17px] leading-[1.65] whitespace-pre-wrap first-letter:text-4xl first-letter:float-left first-letter:mr-1.5 first-letter:leading-[0.9] first-letter:text-primary" data-testid="text-script">
              {tidy(matched.script)}
            </p>
          </section>
        )}

        {!replay && speech && (
          <StoryVideo
            video={video}
            photoUrl={photoUrl}
            onCheckAgain={checkAgain}
            onGenerate={photoUrl && (video.status === 'idle' || video.status === 'failed') && phase === 'done' ? () => { void startVideo(speech.url, speech.voiceName); } : null}
            canGenerate={!locked}
          />
        )}

        {resultReady && speech && (
          <TalePlayer title={matched?.title ?? null} origin={matched?.origin ?? null} script={matched?.script ?? null}
            videoUrl={video.status === 'completed' ? video.videoUrl : null} audioUrl={speech.url} voiceName={speech.voiceName}
            poster={photoUrl}
            notice={keepFailed ? (
              <div className="mt-3"><ErrorNoteInline onRetry={() => persist(keepFailed)} /></div>
            ) : null}
            onTellAnother={tellAnother} tellDisabled={locked} />
        )}

        {!replay && noMatch && (
          <NoMatch story={noMatch} onPick={pickSuggestion} onRetry={describeAgain} disabled={locked} />
        )}

        {!replay && transcript && !resultReady && !waiting && (
          <p className="mx-6 mb-5 border-l-2 border-accent pl-3 font-serif italic text-[15px] leading-relaxed text-muted-foreground line-clamp-4" data-testid="text-transcript">
            {transcript}
          </p>
        )}

        {!showingResult && <form onSubmit={submitTyped} className="mx-6 mb-6 mt-2 rounded-2xl border border-dashed border-input p-4 bg-background/50">
          <label htmlFor="typed" className="flex items-center gap-2 text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground">
            <Feather className="h-3.5 w-3.5" /> Or type it
          </label>
          <textarea
            id="typed"
            data-testid="input-typed-text"
            value={typed}
            maxLength={MAX_CHARS}
            onChange={(e) => setTyped(e.target.value)}
            rows={3}
            placeholder="The one about the monkey and the shark…"
            className="mt-2 w-full resize-y rounded-xl bg-card border border-card-border px-3 py-2 text-[15px] font-serif leading-relaxed placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-ring/40"
          />
          <div className="mt-2 flex items-center justify-between">
            <span className="font-mono text-[11px] text-muted-foreground" data-testid="text-char-count">{typed.length ? `${typed.length} / ${MAX_CHARS}` : ''}</span>
            <button
              type="submit"
              data-testid="button-narrate-typed"
              disabled={!typed.trim() || locked}
              className="rounded-full bg-secondary text-secondary-foreground px-4 py-2 text-sm font-medium transition-transform active:scale-95 hover:-translate-y-0.5 disabled:opacity-40 disabled:hover:translate-y-0"
            >
              Find it
            </button>
          </div>
        </form>}

        {!showingResult && <KeptTales tales={archive.tales} selectedId={null} onPick={pickKept} disabled={locked}
          failed={archive.failed} onRetry={() => setArchive(safeRead())} />
        }

        {!showingResult && <StorytellerPanel locked={videoActive} />}

        <footer className="px-6 pb-8 text-[12.5px] leading-relaxed text-muted-foreground border-t border-border/70 pt-5" data-testid="text-footer">
          <p>Recordings aren't saved. Finished tales can be shared by link.</p>
        </footer>
      </div>
    </main>
  );
}

function ErrorNoteInline({ onRetry }: { onRetry: () => void }) {
  return (
    <div role="alert" className="flex items-center justify-between gap-3 rounded-2xl border border-destructive/25 bg-destructive/[0.05] px-4 py-3">
      <p className="font-serif italic text-[14.5px] text-destructive">That didn't work. Try again?</p>
      <button type="button" onClick={onRetry} data-testid="button-retry-keep"
        className="shrink-0 rounded-full bg-secondary text-secondary-foreground px-3.5 py-1.5 text-[13px] font-medium active:scale-95 transition-transform">Try again</button>
    </div>
  );
}

function Header({ compact = false }: { compact?: boolean }) {
  return (
    <header className="px-6 pt-8 pb-4 fv-rise">
      <div className="flex items-center gap-2">
        <svg viewBox="0 0 32 32" className="h-7 w-7" aria-hidden>
          <circle cx="16" cy="16" r="15" fill="hsl(var(--secondary))" />
          <path d="M16 6c3 4 3 8 0 10s-3 6 0 10" stroke="hsl(var(--accent))" strokeWidth="2.2" fill="none" strokeLinecap="round" />
          <circle cx="16" cy="16" r="2.4" fill="hsl(var(--primary))" />
        </svg>
        <span className="font-serif text-lg font-semibold tracking-tight">FolkVoice</span>
      </div>
      {!compact && <><h1 className="mt-6 font-serif text-[2.1rem] leading-[1.05] tracking-tight text-secondary">
        Tell it the way your <em className="text-primary">grandfather</em> told it.
      </h1>
      <p className="mt-3 text-[15px] text-muted-foreground leading-relaxed">
        Say what you remember. We'll tell you the rest.
      </p></>}
    </header>
  );
}

function RecordButton({ phase, disabled, onClick, seconds }: { phase: Phase; disabled: boolean; onClick: () => void; seconds: number }) {
  const rec = phase === 'recording';
  const pct = Math.min(1, seconds / MAX_SECONDS);
  const C = 2 * Math.PI * 92;
  const spinning = phase === 'transcribing' || phase === 'finding' || phase === 'writing' || phase === 'voicing' || phase === 'requesting';
  return (
    <div className="relative mt-6 h-[200px] w-[200px] grid place-items-center">
      {rec && (
        <>
          <span className="absolute inset-6 rounded-full bg-primary/40 fv-ring" />
          <span className="absolute inset-6 rounded-full bg-primary/30 fv-ring" style={{ animationDelay: '.9s' }} />
        </>
      )}
      <svg viewBox="0 0 200 200" className={`absolute inset-0 ${spinning ? 'fv-spin' : ''}`} aria-hidden>
        <circle cx="100" cy="100" r="92" fill="none" stroke="hsl(var(--border))" strokeWidth="2" strokeDasharray={rec ? undefined : '2 7'} />
        {rec && (
          <circle cx="100" cy="100" r="92" fill="none" stroke="hsl(var(--accent))" strokeWidth="4" strokeLinecap="round"
            strokeDasharray={C} strokeDashoffset={C * (1 - pct)} transform="rotate(-90 100 100)" style={{ transition: 'stroke-dashoffset .3s linear' }} />
        )}
      </svg>
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        data-testid="button-record"
        aria-pressed={rec}
        aria-label={rec ? 'Stop' : 'Record'}
        className={`relative h-[148px] w-[148px] rounded-full grid place-items-center transition-all duration-300 ease-out active:scale-95 hover:scale-[1.03] disabled:opacity-60 disabled:hover:scale-100 focus:outline-none focus-visible:ring-4 focus-visible:ring-ring/40
          ${rec ? 'bg-secondary text-secondary-foreground' : 'bg-primary text-primary-foreground'}
          shadow-[inset_0_-8px_0_hsl(0_0%_0%/0.12),0_18px_40px_-14px_hsl(6_62%_30%/0.6)]`}
      >
        <span className="flex flex-col items-center gap-1.5">
          {rec ? <Square className="h-9 w-9 fill-current" /> : <Mic className="h-10 w-10" strokeWidth={1.8} />}
          <span className="text-xs font-semibold uppercase tracking-[0.18em]">{rec ? 'Stop' : 'Record'}</span>
        </span>
      </button>
    </div>
  );
}

function ProgressDots() {
  return (
    <div className="mt-3 flex items-end gap-1 h-5" aria-hidden>
      {[0, 1, 2, 3, 4].map((i) => (
        <span key={i} className="w-1 h-full rounded-full bg-accent fv-bar" style={{ animationDelay: `${i * 0.12}s` }} />
      ))}
    </div>
  );
}
