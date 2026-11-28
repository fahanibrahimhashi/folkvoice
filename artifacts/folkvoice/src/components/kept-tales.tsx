import { useState } from 'react';
import type { KeptTale } from '@/lib/tale-archive';
import { shortOrigin, tidy } from '@/components/tale-result';

function Thumb({ tale }: { tale: KeptTale }) {
  const [bad, setBad] = useState(false);
  return (
    <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-secondary grid place-items-center">
      {tale.thumbnailUrl && !bad
        ? <img src={tale.thumbnailUrl} alt="" className="h-full w-full object-cover" onError={() => setBad(true)} />
        : <span className="font-serif text-xl text-accent">{(tale.title.trim()[0] ?? 'F').toUpperCase()}</span>}
    </div>
  );
}

export function KeptTales({ tales, selectedId, onPick, disabled, failed, onRetry }: {
  tales: KeptTale[];
  selectedId: string | null;
  onPick: (t: KeptTale) => void;
  disabled: boolean;
  failed: boolean;
  onRetry: () => void;
}) {
  if (!tales.length && !failed) return null;
  return (
    <section className="mx-6 mb-6" aria-labelledby="kept-head" data-testid="section-tales-kept">
      <h2 id="kept-head" className="text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground">Tales kept</h2>
      {failed ? (
        <div role="alert" className="mt-2 flex items-center justify-between gap-3 rounded-2xl border border-destructive/25 bg-destructive/[0.05] px-4 py-3">
          <p className="font-serif italic text-[15px] text-destructive">That didn't work. Try again?</p>
          <button type="button" onClick={onRetry} data-testid="button-retry-kept" className="rounded-full bg-secondary text-secondary-foreground px-3.5 py-1.5 text-[13px] font-medium">Try again</button>
        </div>
      ) : (
        <ul className="mt-2 space-y-2">
          {tales.map((t) => (
            <li key={t.id}>
              <button type="button" onClick={() => onPick(t)} disabled={disabled} data-testid={`button-kept-${t.id}`}
                aria-current={selectedId === t.id}
                className={`w-full flex items-center gap-3 rounded-2xl border px-3 py-2.5 text-left transition-transform active:scale-[0.98] hover:-translate-y-0.5 disabled:opacity-50 disabled:hover:translate-y-0 ${selectedId === t.id ? 'border-primary/40 bg-primary/[0.05]' : 'border-card-border bg-background/60'}`}>
                <Thumb tale={t} />
                <span className="min-w-0">
                  <span className="block truncate font-serif text-[16px] text-secondary">{tidy(t.title)}</span>
                  {t.origin && <span className="block truncate font-mono text-[10.5px] uppercase tracking-[0.12em] text-muted-foreground">{shortOrigin(t.origin)}</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
