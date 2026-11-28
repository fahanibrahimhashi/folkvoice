import { BookOpen, RotateCcw } from 'lucide-react';
import type { StoryResult, TaleSuggestion } from '@workspace/api-client-react';

/** Display-only punctuation tidy. Never changes words, only em dashes. */
export function tidy(s: string | null | undefined): string {
  return (s ?? '').replace(/\s*\u2014\s*/g, ', ').replace(/,\s*,/g, ',');
}

export function shortOrigin(origin: string | null | undefined): string {
  const value = tidy(origin).trim();
  if (/\bswahili\b/i.test(value)) return 'East Africa · Swahili';
  if (/\bpanchatantra\b/i.test(value)) return 'India · Panchatantra';
  if (/\baesop\b|æsop/i.test(value)) return 'Greece · Aesop';
  if (/\bgrimm\b/i.test(value)) return 'Germany · Grimm';
  return value.split(/[;,]/u)[0].trim().slice(0, 80);
}

export function OriginTag({ origin, className = '' }: { origin: string | null | undefined; className?: string }) {
  const o = shortOrigin(origin);
  if (!o) return null;
  return (
    <span className={`inline-flex items-center rounded-full border border-primary/25 bg-primary/[0.06] px-2.5 py-0.5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-primary ${className}`} data-testid="text-tale-origin">
      {o}
    </span>
  );
}

export function ErrorNote({ onRetry, disabled, label = 'Try again', testId = 'text-error', retryTestId = 'button-retry' }: {
  onRetry: () => void; disabled?: boolean; label?: string; testId?: string; retryTestId?: string;
}) {
  return (
    <div role="alert" className="mx-6 mb-6 flex items-center justify-between gap-3 rounded-2xl border border-destructive/25 bg-destructive/[0.05] px-4 py-3 fv-rise" data-testid={testId}>
      <p className="font-serif italic text-[15px] text-destructive">That didn't work. Try again?</p>
      <button type="button" onClick={onRetry} disabled={disabled} data-testid={retryTestId}
        className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-secondary text-secondary-foreground px-3.5 py-1.5 text-[13px] font-medium active:scale-95 transition-transform disabled:opacity-40">
        <RotateCcw className="h-3.5 w-3.5" /> {label}
      </button>
    </div>
  );
}

export function NoMatch({ story, onPick, onRetry, disabled }: { story: StoryResult; onPick: (s: TaleSuggestion) => void; onRetry: () => void; disabled: boolean }) {
  const sugg = (story.suggestions ?? []).slice(0, 3);
  return (
    <section className="mx-6 mb-6 rounded-2xl border border-card-border bg-background/70 p-5 fv-rise" aria-labelledby="nm-head" data-testid="section-no-match">
      <h2 id="nm-head" className="font-serif text-[1.35rem] leading-tight text-secondary">
        {sugg.length ? 'Did you mean one of these?' : "We couldn't place that one."}
      </h2>
      {sugg.length > 0 && (
        <div className="mt-3 space-y-2">
          {sugg.map((s) => (
            <button key={s.id} type="button" onClick={() => onPick(s)} disabled={disabled} data-testid={`button-suggestion-${s.id}`}
              className="w-full flex items-center gap-3 rounded-xl border border-card-border bg-card px-4 py-3 text-left transition-transform active:scale-[0.98] hover:-translate-y-0.5 disabled:opacity-50 disabled:hover:translate-y-0">
              <BookOpen className="h-4 w-4 shrink-0 text-primary" />
              <span className="min-w-0">
                <span className="block font-serif text-[16px] text-secondary">{tidy(s.title)}</span>
                <span className="block font-mono text-[10.5px] uppercase tracking-[0.12em] text-muted-foreground">{shortOrigin(s.origin)}</span>
              </span>
            </button>
          ))}
        </div>
      )}
      <button type="button" onClick={onRetry} disabled={disabled} data-testid="button-retry-describe"
        className="mt-4 inline-flex items-center gap-2 rounded-full border border-input px-4 py-2 text-sm active:scale-95 transition-transform disabled:opacity-50">
        <RotateCcw className="h-4 w-4" /> Say it differently
      </button>
    </section>
  );
}
