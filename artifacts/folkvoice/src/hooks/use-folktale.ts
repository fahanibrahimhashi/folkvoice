import { useCallback, useEffect, useRef } from 'react';
import { getStreamStoryUrl } from '@workspace/api-client-react';
import type { StoryInput, StoryResult } from '@workspace/api-client-react';

/**
 * Streaming folktale lookup. Explicit exception to the generated hooks:
 * the generated useStreamStory cannot parse Server-Sent Events, so this
 * reads POST /api/story/stream with fetch + ReadableStream.
 */

export type FolktaleProgress = { phase: 'finding' | 'writing'; reasoning?: string };

export class FolktaleError extends Error {
  aborted: boolean;
  constructor(message: string, aborted = false) {
    super(message);
    this.name = 'FolktaleError';
    this.aborted = aborted;
  }
}

function isStoryResult(v: unknown): v is StoryResult {
  if (!v || typeof v !== 'object') return false;
  const o = v as Record<string, unknown>;
  return (o.status === 'matched' || o.status === 'no_match') && typeof o.reasoning === 'string' && Array.isArray(o.sources);
}

export function useFolktale() {
  const ctrlRef = useRef<AbortController | null>(null);

  const abort = useCallback(() => {
    ctrlRef.current?.abort();
    ctrlRef.current = null;
  }, []);

  useEffect(() => () => abort(), [abort]);

  const run = useCallback(async (input: StoryInput, onProgress: (p: FolktaleProgress) => void): Promise<StoryResult> => {
    ctrlRef.current?.abort();
    const ctrl = new AbortController();
    ctrlRef.current = ctrl;
    const url = getStreamStoryUrl();
    let res: Response;
    try {
      res = await fetch(url, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
        body: JSON.stringify(input),
        signal: ctrl.signal,
      });
    } catch (e) {
      if (ctrl.signal.aborted) throw new FolktaleError('aborted', true);
      void e;
      throw new FolktaleError('We could not reach the server. Check your connection and try again.');
    }

    if (!res.ok) {
      let msg = 'We could not look up your tale just now. Your description is safe — try again.';
      try {
        const body = (await res.json()) as { error?: unknown };
        if (body && typeof body.error === 'string' && body.error) msg = body.error;
      } catch { /* non-JSON error body */ }
      throw new FolktaleError(msg);
    }
    if (!res.body) throw new FolktaleError('The server sent an empty response. Try again.');

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buf = '';

    const handleEvent = (block: string): StoryResult | null => {
      const data = block
        .split(/\r?\n/)
        .filter((l) => l.startsWith('data:'))
        .map((l) => l.slice(5).replace(/^ /, ''))
        .join('\n');
      if (!data) return null; // keepalive comment or empty block
      let ev: unknown;
      try { ev = JSON.parse(data); } catch { throw new FolktaleError('The tale lookup sent a garbled reply. Try again.'); }
      const o = ev as { type?: unknown; phase?: unknown; reasoning?: unknown; story?: unknown; error?: unknown };
      if (o.type === 'progress' && (o.phase === 'finding' || o.phase === 'writing')) {
        onProgress({ phase: o.phase, reasoning: typeof o.reasoning === 'string' && o.reasoning.trim() ? o.reasoning : undefined });
        return null;
      }
      if (o.type === 'result') {
        if (!isStoryResult(o.story)) throw new FolktaleError('The tale lookup returned something unexpected. Try again.');
        return o.story;
      }
      if (o.type === 'error') {
        throw new FolktaleError(typeof o.error === 'string' && o.error ? o.error : 'The tale could not be found just now. Try again.');
      }
      return null;
    };

    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (ctrl.signal.aborted) throw new FolktaleError('aborted', true);
        buf += decoder.decode(value ?? new Uint8Array(), { stream: !done });
        buf = buf.replace(/\r\n/g, '\n');
        let idx: number;
        while ((idx = buf.indexOf('\n\n')) !== -1) {
          const block = buf.slice(0, idx);
          buf = buf.slice(idx + 2);
          const result = handleEvent(block);
          if (result) {
            try { await reader.cancel(); } catch { /* ignore */ }
            return result;
          }
        }
        if (done) {
          if (buf.trim()) {
            const result = handleEvent(buf);
            if (result) return result;
          }
          throw new FolktaleError('The connection closed before your tale arrived. Try again.');
        }
      }
    } catch (e) {
      if (ctrl.signal.aborted) throw new FolktaleError('aborted', true);
      if (e instanceof FolktaleError) throw e;
      throw new FolktaleError('The connection dropped while finding your tale. Try again.');
    } finally {
      if (ctrlRef.current === ctrl) ctrlRef.current = null;
    }
  }, []);

  return { run, abort };
}
