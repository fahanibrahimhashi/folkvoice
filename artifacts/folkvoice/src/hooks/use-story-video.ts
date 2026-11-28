import { useCallback, useEffect, useRef, useState } from 'react';
import { getStoryVideo, useCreateStoryVideo } from '@workspace/api-client-react';

const KEY = 'folkvoice:video-job';
const POLL_MS = 10_000;
const MAX_MS = 20 * 60 * 1000;

export type VideoStatus = 'idle' | 'starting' | 'processing' | 'completed' | 'failed' | 'check-error' | 'timeout';

export type VideoState = {
  status: VideoStatus;
  jobId: string | null;
  audioUrl: string | null;
  voiceName: string | null;
  videoUrl: string | null;
  error: string | null;
  startFailed: boolean;
};

type Saved = { jobId: string; audioUrl: string; voiceName: string; startedAt: number };

const IDLE: VideoState = { status: 'idle', jobId: null, audioUrl: null, voiceName: null, videoUrl: null, error: null, startFailed: false };

function readSaved(): Saved | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as Saved;
    return s && typeof s.jobId === 'string' && typeof s.audioUrl === 'string' ? s : null;
  } catch { return null; }
}
function writeSaved(s: Saved | null) {
  try { if (s) sessionStorage.setItem(KEY, JSON.stringify(s)); else sessionStorage.removeItem(KEY); } catch { /* ignore */ }
}

function errText(e: unknown, fallback: string) {
  const o = e as { data?: { error?: unknown } } | null;
  if (o?.data && typeof o.data.error === 'string' && o.data.error) return o.data.error;
  return fallback;
}

/** Restored job from a previous page load (read once, synchronously). */
export function peekSavedVideoJob(): Saved | null {
  return typeof window === 'undefined' ? null : readSaved();
}

export function useStoryVideo() {
  const create = useCreateStoryVideo();
  const createRef = useRef(create.mutateAsync);
  createRef.current = create.mutateAsync;

  const [state, setState] = useState<VideoState>(() => {
    const saved = readSaved();
    // Restore synchronously: child audio effects run before the restore effect.
    return saved ? { ...IDLE, status: 'processing', jobId: saved.jobId, audioUrl: saved.audioUrl, voiceName: saved.voiceName } : IDLE;
  });
  const genRef = useRef(0);
  const timerRef = useRef<number | null>(null);
  const startedAtRef = useRef(0);
  const mountedRef = useRef(true);

  const clearTimer = () => { if (timerRef.current) window.clearTimeout(timerRef.current); timerRef.current = null; };

  const poll = useCallback((jobId: string, gen: number) => {
    clearTimer();
    const tick = async () => {
      if (!mountedRef.current || gen !== genRef.current) return;
      if (Date.now() - startedAtRef.current > MAX_MS) {
        setState((s) => ({ ...s, status: 'timeout', error: 'The animation is taking longer than twenty minutes. Your audio is ready; you can check again later.' }));
        return;
      }
      try {
        const v = await getStoryVideo(jobId);
        if (!mountedRef.current || gen !== genRef.current) return;
        if (v.status === 'COMPLETED' && v.videoUrl) {
          writeSaved(null);
          setState((s) => ({ ...s, status: 'completed', videoUrl: v.videoUrl, error: null }));
        } else if (v.status === 'FAILED' || (v.status === 'COMPLETED' && !v.videoUrl)) {
          writeSaved(null);
          setState((s) => ({ ...s, status: 'failed', error: v.error || 'The animation could not be made. Your narration audio is still below.' }));
        } else {
          setState((s) => ({ ...s, status: 'processing', error: null }));
          timerRef.current = window.setTimeout(tick, POLL_MS);
        }
      } catch (e) {
        if (!mountedRef.current || gen !== genRef.current) return;
        setState((s) => ({ ...s, status: 'check-error', error: errText(e, 'We lost touch while checking on the animation. It may still be running.') }));
      }
    };
    void tick();
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    const saved = readSaved();
    if (saved) {
      const gen = ++genRef.current;
      startedAtRef.current = saved.startedAt;
      setState({ ...IDLE, status: 'processing', jobId: saved.jobId, audioUrl: saved.audioUrl, voiceName: saved.voiceName });
      poll(saved.jobId, gen);
    }
    return () => { mountedRef.current = false; clearTimer(); };
  }, [poll]);

  /** Starts exactly one paid job. Never retried automatically. */
  const start = useCallback(async (audioUrl: string, voiceName: string) => {
    clearTimer();
    const gen = ++genRef.current;
    setState({ ...IDLE, status: 'starting', audioUrl, voiceName });
    try {
      const v = await createRef.current({ data: { audioUrl } });
      if (!mountedRef.current || gen !== genRef.current) return;
      const startedAt = Date.now();
      startedAtRef.current = startedAt;
      if (v.status === 'COMPLETED' && v.videoUrl) {
        setState((s) => ({ ...s, status: 'completed', jobId: v.jobId, videoUrl: v.videoUrl }));
        return;
      }
      if (v.status === 'FAILED') {
        setState((s) => ({ ...s, status: 'failed', jobId: v.jobId, error: v.error || 'The animation could not be started.' }));
        return;
      }
      writeSaved({ jobId: v.jobId, audioUrl, voiceName, startedAt });
      setState((s) => ({ ...s, status: 'processing', jobId: v.jobId }));
      timerRef.current = window.setTimeout(() => poll(v.jobId, gen), POLL_MS);
    } catch (e) {
      if (!mountedRef.current || gen !== genRef.current) return;
      setState((s) => ({ ...s, status: 'failed', startFailed: true, error: errText(e, 'The animation could not be started. Your narration audio is ready below.') }));
    }
  }, [poll]);

  /** GET-only status check; never creates a new job. */
  const checkAgain = useCallback(() => {
    const id = state.jobId;
    if (!id) return;
    const gen = ++genRef.current;
    startedAtRef.current = Date.now();
    setState((s) => ({ ...s, status: 'processing', error: null }));
    timerRef.current = window.setTimeout(() => poll(id, gen), 0);
  }, [state.jobId, poll]);

  const reset = useCallback(() => {
    clearTimer();
    genRef.current++;
    writeSaved(null);
    setState(IDLE);
  }, []);

  const active = state.status === 'starting' || state.status === 'processing';
  return { video: state, start, checkAgain, reset, active };
}
