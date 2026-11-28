import assert from 'node:assert/strict';
import { test, beforeEach } from 'node:test';
import { keepTale, readKeptTales } from '../src/lib/tale-archive.ts';

let values;
const key = 'folkvoice:tales-kept:v1';
const tale = (id = 'one') => ({
  id, title: 'The Monkey and the Shark', origin: 'East Africa · Swahili',
  script: 'A remembered traditional tale.',
  videoUrl: `https://example.com/api/media/${id}.mp4`,
  audioUrl: `https://example.com/api/audio/${id}.mp3`,
  voiceName: 'Lily', thumbnailUrl: 'https://example.com/api/media/portrait.jpg',
  keptAt: 1000,
});
beforeEach(() => {
  values = new Map();
  globalThis.window = {
    localStorage: {
      getItem: k => values.get(k) ?? null,
      setItem: (k, v) => values.set(k, v),
    },
  };
});

test('a new browser has no invented or example tales', () => {
  assert.deepEqual(readKeptTales(), []);
});
test('finished tale metadata survives another read without losing older tales', () => {
  keepTale(tale());
  keepTale({ ...tale('two'), keptAt: 2000 });
  assert.deepEqual(readKeptTales().map(t => t.id), ['two', 'one']);
  assert.equal(readKeptTales()[1].videoUrl, tale().videoUrl);
});
test('repeated completion does not duplicate a tale or change its original date', () => {
  keepTale(tale());
  keepTale({ ...tale(), keptAt: 9000 });
  assert.equal(readKeptTales().length, 1);
  assert.equal(readKeptTales()[0].keptAt, 1000);
});
test('the same video with a different incoming id still has one stable entry', () => {
  keepTale(tale());
  keepTale({ ...tale(), id: 'different-id', keptAt: 3000 });
  assert.equal(readKeptTales().length, 1);
  assert.equal(readKeptTales()[0].id, 'one');
});
test('only the metadata allowlist is saved, not original recordings or recollections', () => {
  keepTale({ ...tale(), transcript: 'A private recollection', recording: 'not media metadata' });
  const raw = values.get(key);
  assert(!raw.includes('private recollection'));
  assert(!raw.includes('recording'));
});
test('malformed history is reported and never overwritten by a new result', () => {
  values.set(key, '{"broken":');
  assert.throws(() => readKeptTales());
  assert.throws(() => keepTale(tale()));
  assert.equal(values.get(key), '{"broken":');
});
test('unsafe or unfinished media is rejected without changing existing history', () => {
  keepTale(tale());
  const previous = values.get(key);
  for (const patch of [{ videoUrl: '' }, { videoUrl: 'javascript:alert(1)' }, { thumbnailUrl: 'data:image/png,abc' }, { script: '' }]) {
    assert.throws(() => keepTale({ ...tale('two'), ...patch }));
  }
  assert.equal(values.get(key), previous);
});
test('full or blocked storage reports failure and preserves the last saved list', () => {
  keepTale(tale());
  const previous = values.get(key);
  window.localStorage.setItem = () => { throw new Error('quota'); };
  assert.throws(() => keepTale(tale('two')), /quota/);
  assert.equal(values.get(key), previous);
});
test('storage reads never fetch, transcribe, narrate or generate video', () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = () => { throw new Error('A saved tale must not generate anything'); };
  try {
    keepTale(tale());
    assert.equal(readKeptTales()[0].videoUrl, tale().videoUrl);
  } finally { globalThis.fetch = originalFetch; }
});
