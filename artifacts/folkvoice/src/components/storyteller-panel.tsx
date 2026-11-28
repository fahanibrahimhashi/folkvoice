import { useEffect, useRef, useState } from 'react';
import { getGetStorytellerQueryKey, useGetStoryteller } from '@workspace/api-client-react';
import { useAuth } from '@workspace/replit-auth-web';
import { ImageUp, LogIn, LogOut, UserRound } from 'lucide-react';
import { usePortraitUpload } from '@/hooks/use-portrait-upload';

export function useStorytellerQuery() {
  return useGetStoryteller({
    query: { queryKey: getGetStorytellerQueryKey(), staleTime: 60_000, refetchOnWindowFocus: true, refetchOnMount: true },
  });
}

export function StorytellerPanel({ locked }: { locked: boolean }) {
  const { data, isLoading, isError, refetch } = useStorytellerQuery();
  const auth = useAuth();
  const up = usePortraitUpload();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const lastFileRef = useRef<File | null>(null);

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    await send(f);
  };

  const send = async (f: File) => {
    lastFileRef.current = f;
    setPreview(URL.createObjectURL(f));
    await up.upload(f);
    // A rejected candidate must never look like the saved shared portrait.
    setPreview(null);
  };

  const photo = data?.photoUrl ?? null;
  const shown = preview ?? photo;
  const stageText: Record<string, string> = {
    checking: 'Checking the image…',
    requesting: 'Preparing upload…',
    uploading: `Uploading… ${Math.round(up.progress * 100)}%`,
    saving: 'Setting as storyteller…',
    done: 'Storyteller updated.',
  };

  return (
    <section className="mx-6 mb-6 rounded-2xl border border-card-border bg-background/60 p-4 fv-rise" aria-labelledby="s-head" data-testid="section-storyteller">
      <div className="flex items-baseline justify-between">
        <h2 id="s-head" className="text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground">Storyteller</h2>
        {auth.isAuthenticated && (
          <button onClick={auth.logout} data-testid="button-logout" className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground">
            <LogOut className="h-3 w-3" /> Log out
          </button>
        )}
      </div>
      <div className="mt-3 flex gap-4">
        <div className="h-20 w-20 shrink-0 overflow-hidden rounded-2xl border border-card-border bg-muted grid place-items-center">
          {isLoading ? <div className="h-full w-full animate-pulse bg-muted" />
            : shown ? <img src={shown} alt="Storyteller portrait" className={`h-full w-full object-cover ${preview && up.busy ? 'opacity-60' : ''}`} data-testid="img-storyteller" />
            : <UserRound className="h-8 w-8 text-muted-foreground/60" />}
        </div>
        <div className="min-w-0 flex-1 text-[13px] leading-relaxed text-muted-foreground">
          {isError ? (
            <p>That didn't work. Try again? <button onClick={() => void refetch()} className="underline text-foreground" data-testid="button-retry-storyteller">Try again</button></p>
          ) : isLoading ? (
            <p>Loading…</p>
          ) : photo ? (
            <p data-testid="text-storyteller-status">All set.</p>
          ) : !data?.ownerConfigured ? (
            <p data-testid="text-owner-missing">No photo yet.</p>
          ) : (
            <p data-testid="text-no-photo">No photo yet.</p>
          )}
        </div>
      </div>

      {!isLoading && !isError && data?.ownerConfigured && (
        <div className="mt-4 border-t border-border/70 pt-3 text-[13px]">
          {auth.isLoading ? null : !auth.isAuthenticated ? (
            <div className="flex items-center justify-between gap-3">
              <span className="text-muted-foreground">Owner? Log in to {photo ? 'change' : 'add'} the photo.</span>
              <button onClick={auth.login} data-testid="button-login" className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-secondary text-secondary-foreground px-3 py-1.5 text-xs font-medium active:scale-95 transition-transform">
                <LogIn className="h-3.5 w-3.5" /> Log in
              </button>
            </div>
          ) : !data.canManage ? (
            <p className="text-muted-foreground" data-testid="text-no-permission">Only the owner can change this photo.</p>
          ) : (
            <div>
              <p className="text-muted-foreground">One clear, front-facing face. JPEG, PNG or WebP, 256px or larger, up to 8 MB.</p>
              <p className="mt-1.5 text-muted-foreground">Photos are public. Only use a face you have permission to use.</p>
              <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={onFile} data-testid="input-portrait" />
              <button onClick={() => inputRef.current?.click()} disabled={up.busy || locked} data-testid="button-upload-portrait"
                className="mt-3 inline-flex items-center gap-2 rounded-full bg-primary text-primary-foreground px-4 py-2 text-sm font-medium active:scale-95 transition-transform disabled:opacity-50">
                <ImageUp className="h-4 w-4" /> {photo ? 'Replace photo' : 'Upload photo'}
              </button>
              {locked && !up.busy && <p className="mt-2 text-[12px] text-muted-foreground">You can change the photo when this tale is done.</p>}
              {stageText[up.stage] && <p role="status" className="mt-2 font-serif italic text-secondary" data-testid="status-upload">{stageText[up.stage]}</p>}
              {up.stage === 'uploading' && (
                <div className="mt-1.5 h-1.5 rounded-full bg-muted overflow-hidden">
                  <div className="h-full w-full bg-accent origin-left transition-transform" style={{ transform: `scaleX(${up.progress})` }} />
                </div>
              )}
              {up.error && (
                <p role="alert" className="mt-2 font-serif italic text-destructive" data-testid="text-upload-error">
                  That didn't work. Try again?{' '}
                  <button onClick={() => { const f = lastFileRef.current; if (f) void send(f); }} disabled={up.busy || locked || !lastFileRef.current}
                    className="not-italic underline text-foreground disabled:opacity-50" data-testid="button-retry-upload">Try again</button>
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
