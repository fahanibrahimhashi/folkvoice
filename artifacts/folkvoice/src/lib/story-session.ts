import type { StoryResult } from '@workspace/api-client-react';

const KEY = 'folkvoice:story';

export type SavedStory = {
  transcript: string;
  lang: string | null;
  source: 'voice' | 'typed';
  story: StoryResult;
  speech: { url: string; voiceName: string } | null;
};

export function readSavedStory(): SavedStory | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as SavedStory;
    if (!s || typeof s.transcript !== 'string' || !s.story || s.story.status !== 'matched' || typeof s.story.script !== 'string') return null;
    return s;
  } catch { return null; }
}

export function writeSavedStory(s: SavedStory | null) {
  try { if (s) sessionStorage.setItem(KEY, JSON.stringify(s)); else sessionStorage.removeItem(KEY); } catch { /* ignore */ }
}
