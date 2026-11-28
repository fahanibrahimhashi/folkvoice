import { RefreshCw, Clapperboard } from 'lucide-react';
import type { VideoState } from '@/hooks/use-story-video';

/** Non-completed video states only. The finished video lives in TalePlayer. */
export function StoryVideo({ video, photoUrl, onCheckAgain, onGenerate, canGenerate }: {
  video: VideoState;
  photoUrl: string | null;
  onCheckAgain: () => void;
  onGenerate: (() => void) | null;
  canGenerate: boolean;
}) {
  const pending = video.status === 'starting' || video.status === 'processing';
  if (video.status === 'completed') return null;
  if (video.status === 'idle' && !onGenerate) return null;

  if (pending) {
    return (
      <section className="mx-6 mb-5 fv-rise" aria-label="Video">
        <div className="relative aspect-square overflow-hidden rounded-[1.75rem] bg-secondary text-secondary-foreground">
          {photoUrl && <img src={photoUrl} alt="" className="absolute inset-0 h-full w-full object-cover opacity-35 blur-[2px] scale-105" />}
          <div className="relative h-full grid place-items-center text-center p-6">
            <div>
              <div className="mx-auto flex items-end gap-1 h-8 w-fit" aria-hidden>
                {[0, 1, 2, 3, 4, 5, 6].map((i) => <span key={i} className="w-1 h-full rounded-full bg-accent fv-bar" style={{ animationDelay: `${i * 0.1}s` }} />)}
              </div>
              <p className="mt-4 font-serif italic text-xl" data-testid="status-video">Bringing it to life…</p>
            </div>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="mx-6 mb-5 rounded-2xl border border-card-border bg-background/70 p-4 fv-rise" aria-label="Video">
      {video.status === 'idle' ? (
        <div className="flex items-center justify-between gap-3">
          <p className="flex items-center gap-2 font-serif italic text-secondary"><Clapperboard className="h-4 w-4 text-primary" /> Want to see it told?</p>
          <button onClick={onGenerate ?? undefined} disabled={!canGenerate} data-testid="button-generate-video"
            className="rounded-full bg-primary text-primary-foreground px-4 py-1.5 text-sm font-medium active:scale-95 transition-transform disabled:opacity-50">
            Make video
          </button>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-3" role="alert">
          <p className="font-serif italic text-[15px] text-destructive" data-testid="text-video-error">
            {video.status === 'timeout' ? 'Still working. Check again?' : "That didn't work. Try again?"}
          </p>
          {(video.status === 'check-error' || video.status === 'timeout') && video.jobId ? (
            <button onClick={onCheckAgain} data-testid="button-check-video"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-secondary text-secondary-foreground px-3.5 py-1.5 text-[13px] font-medium active:scale-95 transition-transform">
              <RefreshCw className="h-3.5 w-3.5" /> Check again
            </button>
          ) : video.status === 'failed' && onGenerate ? (
            <button onClick={onGenerate} disabled={!canGenerate} data-testid="button-retry-video"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-secondary text-secondary-foreground px-3.5 py-1.5 text-[13px] font-medium active:scale-95 transition-transform disabled:opacity-50">
              <RefreshCw className="h-3.5 w-3.5" /> Try again
            </button>
          ) : null}
        </div>
      )}
    </section>
  );
}
