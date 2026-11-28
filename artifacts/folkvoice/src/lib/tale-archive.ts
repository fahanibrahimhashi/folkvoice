/** A personal, browser-local index of finished media, never the media bytes. */
export type KeptTale = {
  id: string;
  title: string;
  origin: string;
  script: string;
  videoUrl: string;
  audioUrl: string | null;
  voiceName: string;
  thumbnailUrl: string | null;
  keptAt: number;
};

const KEY = 'folkvoice:tales-kept:v1';

function mediaUrl(value: unknown): value is string {
  if (typeof value !== 'string' || !value.trim()) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password;
  } catch { return false; }
}

function isKeptTale(value: unknown): value is KeptTale {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return typeof v.id === 'string' && !!v.id.trim() &&
    typeof v.title === 'string' && !!v.title.trim() &&
    typeof v.origin === 'string' && !!v.origin.trim() &&
    typeof v.script === 'string' && !!v.script.trim() &&
    mediaUrl(v.videoUrl) &&
    (v.audioUrl === null || mediaUrl(v.audioUrl)) &&
    typeof v.voiceName === 'string' &&
    (v.thumbnailUrl === null || mediaUrl(v.thumbnailUrl)) &&
    typeof v.keptAt === 'number' && Number.isFinite(v.keptAt) && v.keptAt > 0;
}

// Pick fields explicitly so recollections, recordings and temporary blobs
// cannot accidentally be persisted by spreading a larger object into storage.
function metadataOnly(v: KeptTale): KeptTale {
  return {
    id: v.id, title: v.title, origin: v.origin, script: v.script,
    videoUrl: v.videoUrl, audioUrl: v.audioUrl, voiceName: v.voiceName,
    thumbnailUrl: v.thumbnailUrl, keptAt: v.keptAt,
  };
}

export function readKeptTales(): KeptTale[] {
  if (typeof window === 'undefined') return [];
  const raw = window.localStorage.getItem(KEY);
  if (raw === null) return [];
  const entries: unknown = JSON.parse(raw);
  if (!Array.isArray(entries) || !entries.every(isKeptTale)) {
    throw new Error('Saved tales could not be read.');
  }
  return entries.map(metadataOnly);
}

export function keepTale(entry: KeptTale): KeptTale[] {
  if (!isKeptTale(entry)) throw new Error('Only a finished tale can be kept.');
  // Do not overwrite unreadable history or silently remove older tales if
  // storage is blocked/full. Callers retain the result and offer a retry.
  const entries = readKeptTales();
  const previous = entries.find(item => item.id === entry.id || item.videoUrl === entry.videoUrl);
  const next = metadataOnly(previous ? { ...entry, id: previous.id, keptAt: previous.keptAt } : entry);
  const updated = previous
    ? entries.map(item => item === previous ? next : item)
    : [next, ...entries];
  window.localStorage.setItem(KEY, JSON.stringify(updated));
  return updated;
}
