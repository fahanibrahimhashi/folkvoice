import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Download, Pause, Play, RotateCcw, Undo2 } from 'lucide-react';
import { OriginTag, tidy } from '@/components/tale-result';

function absoluteUrl(url: string) {
  try { return new URL(url, window.location.origin).toString(); } catch { return url; }
}

function fileName(title: string | null, ext: string) {
  const slug = (title ?? '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
  return `${slug || 'folkvoice-tale'}.${ext}`;
}

const pauseAll = (sel: 'audio' | 'video') => document.querySelectorAll(sel).forEach((m) => m.pause());

function RetryLine({ onRetry, testId }: { onRetry: () => void; testId: string }) {
  return (
    <div role="alert" className="flex items-center justify-between gap-3">
      <p className="font-serif italic text-[14.5px]">That didn't work. Try again?</p>
      <button type="button" onClick={onRetry} data-testid={testId}
        className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-accent text-accent-foreground px-3.5 py-1.5 text-[13px] font-medium active:scale-95 transition-transform">
        <RotateCcw className="h-3.5 w-3.5" /> Try again
      </button>
    </div>
  );
}

function AudioPlayer({ url, voiceName }: { url: string; voiceName: string }) {
  const ref = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [failed, setFailed] = useState(false);

  useEffect(() => { setPlaying(false); setProgress(0); setFailed(false); }, [url]);

  const toggle = () => {
    const a = ref.current;
    if (!a) return;
    if (a.paused) a.play().catch(() => { setFailed(true); setPlaying(false); });
    else a.pause();
  };
  const reload = () => { setFailed(false); ref.current?.load(); };

  return (
    <div className="rounded-2xl bg-secondary text-secondary-foreground p-4">
      <audio ref={ref} src={url} preload="metadata" data-testid="audio-narration"
        onPlay={() => { setPlaying(true); pauseAll('video'); }}
        onPause={() => setPlaying(false)}
        onError={() => { setFailed(true); setPlaying(false); }}
        onEnded={() => { setPlaying(false); setProgress(1); }}
        onTimeUpdate={(e) => { const a = e.currentTarget; if (a.duration) setProgress(a.currentTime / a.duration); }} />
      {failed ? <RetryLine onRetry={reload} testId="button-retry-audio" /> : (
        <div className="flex items-center gap-4">
          <button onClick={toggle} data-testid="button-play" aria-label={playing ? 'Pause' : 'Play'}
            className="h-14 w-14 shrink-0 rounded-full bg-accent text-accent-foreground grid place-items-center transition-transform active:scale-90 hover:scale-105">
            {playing ? <Pause className="h-6 w-6 fill-current" /> : <Play className="h-6 w-6 fill-current ml-0.5" />}
          </button>
          <div className="flex-1 min-w-0">
            <p className="font-serif text-[15px] truncate" data-testid="text-voice-name">Told by {voiceName.split('·')[0].trim()}</p>
            <div className="mt-2 h-1.5 rounded-full bg-secondary-foreground/15 overflow-hidden">
              <div className="h-full w-full bg-accent origin-left transition-transform duration-200" style={{ transform: `scaleX(${progress})` }} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function TalePlayer({ title, origin, script, videoUrl, audioUrl, voiceName, poster, notice, onTellAnother, tellDisabled }: {
  title: string | null;
  origin: string | null;
  script: string | null;
  videoUrl: string | null;
  audioUrl: string | null;
  voiceName: string;
  poster?: string | null;
  notice?: ReactNode;
  onTellAnother: () => void;
  tellDisabled?: boolean;
}) {
  const vRef = useRef<HTMLVideoElement | null>(null);
  const [vErr, setVErr] = useState(false);
  const [dl, setDl] = useState<'idle' | 'busy' | 'error'>('idle');
  const vSrc = videoUrl ? absoluteUrl(videoUrl) : null;
  const aSrc = audioUrl ? absoluteUrl(audioUrl) : null;

  useEffect(() => { setVErr(false); setDl('idle'); }, [vSrc, aSrc]);

  const reloadVideo = () => { setVErr(false); vRef.current?.load(); };
  const target = vSrc && !vErr ? { url: vSrc, ext: 'mp4' } : aSrc ? { url: aSrc, ext: 'mp3' } : vSrc ? { url: vSrc, ext: 'mp4' } : null;

  const download = async () => {
    if (!target || dl === 'busy') return;
    setDl('busy');
    try {
      const res = await fetch(target.url);
      if (!res.ok) throw new Error(`download ${res.status}`);
      const contentType = res.headers.get('content-type')?.toLowerCase() ?? '';
      if (!/^(video\/|audio\/|application\/octet-stream)/.test(contentType)) throw new Error('Not a media file');
      const blob = await res.blob();
      const href = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = href;
      a.download = fileName(title, target.ext);
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(href), 4000);
      setDl('idle');
    } catch (e) {
      console.warn('Download failed', e);
      setDl('error');
    }
  };

  return (
    <section className="mx-6 mb-6 fv-rise" aria-labelledby="tale-head" data-testid="section-result">
      {vSrc && (
        <div className="relative overflow-hidden rounded-[1.75rem] bg-secondary shadow-[0_24px_50px_-24px_hsl(228_38%_16%/0.55)]">
          <video ref={vRef} src={vSrc} poster={poster ?? undefined} controls playsInline preload="metadata"
            onError={() => setVErr(true)} onPlay={() => pauseAll('audio')}
            className="block aspect-square w-full bg-secondary object-contain" data-testid="video-story" />
          {vErr && (
            <div className="absolute inset-0 grid place-items-center bg-secondary/90 p-6 text-secondary-foreground">
              <RetryLine onRetry={reloadVideo} testId="button-retry-video-load" />
            </div>
          )}
        </div>
      )}
      {aSrc && (!vSrc || vErr) && <div className={vSrc ? 'mt-3' : ''}><AudioPlayer url={aSrc} voiceName={voiceName} /></div>}
      {notice}

      <div className="mt-5">
        {title && (
          <h1 id="tale-head" className="font-serif text-[1.75rem] leading-[1.1] tracking-tight text-secondary" data-testid="text-tale-title">{tidy(title)}</h1>
        )}
        <OriginTag origin={origin} className="mt-2" />
      </div>

      {script && (
        <details className="group mt-4 rounded-2xl border border-card-border bg-background/70" data-testid="details-read-tale">
          <summary className="cursor-pointer list-none px-5 py-3.5 font-serif italic text-[16px] text-secondary flex items-center justify-between">
            Read the tale
            <span className="font-mono text-[11px] not-italic text-muted-foreground transition-transform group-open:rotate-45">+</span>
          </summary>
          <p className="px-5 pb-5 font-serif text-[17px] leading-[1.65] whitespace-pre-wrap first-letter:text-4xl first-letter:float-left first-letter:mr-1.5 first-letter:leading-[0.9] first-letter:text-primary" data-testid="text-script">
            {tidy(script)}
          </p>
        </details>
      )}

      {dl === 'error' && (
        <div className="mt-4 rounded-2xl bg-secondary text-secondary-foreground px-4 py-3"><RetryLine onRetry={download} testId="button-retry-download" /></div>
      )}

      <div className="mt-4 grid grid-cols-2 gap-2.5">
        <button type="button" onClick={download} disabled={!target || dl === 'busy'} data-testid="button-download"
          className="inline-flex items-center justify-center gap-2 rounded-full border border-input bg-card px-4 py-3 text-sm font-medium text-secondary active:scale-95 transition-transform disabled:opacity-50">
          <Download className="h-4 w-4" /> {dl === 'busy' ? 'Saving…' : 'Download'}
        </button>
        <button type="button" onClick={onTellAnother} disabled={tellDisabled} data-testid="button-tell-another"
          className="inline-flex items-center justify-center gap-2 rounded-full bg-primary text-primary-foreground px-4 py-3 text-sm font-medium active:scale-95 transition-transform disabled:opacity-50">
          <Undo2 className="h-4 w-4" /> Tell another
        </button>
      </div>
    </section>
  );
}
