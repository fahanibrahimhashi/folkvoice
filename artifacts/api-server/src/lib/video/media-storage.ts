import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { storage } from "../voice/audio-storage";
import { VoiceError } from "../voice/errors";

export function mediaFile(filename: string) {
  const root = process.env.PUBLIC_OBJECT_SEARCH_PATHS?.split(",")[0]?.trim();
  if (!root) throw new Error("App Storage is not configured");
  const [bucket, ...parts] = root.replace(/^\/+/, "").split("/");
  return storage.bucket(bucket!).file([...parts, "folkvoice-media", filename].join("/"));
}
export function pendingPortraitFile(id: string) {
  const root = process.env.PRIVATE_OBJECT_DIR;
  if (!root) throw new Error("Private App Storage is not configured");
  const [bucket, ...parts] = root.replace(/^\/+/, "").split("/");
  return storage.bucket(bucket!).file([...parts, "portrait-drafts", id].join("/"));
}
export async function portraitUploadUrl(id: string) {
  const file = pendingPortraitFile(id);
  const response = await fetch("http://127.0.0.1:1106/object-storage/signed-object-url", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ bucket_name: file.bucket.name, object_name: file.name, method: "PUT", expires_at: new Date(Date.now() + 10 * 60_000).toISOString() }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new Error("Could not prepare portrait upload");
  const data = await response.json() as { signed_url: string };
  return data.signed_url;
}
export async function persistVideo(url: string, filename: string) {
  const parsed = new URL(url);
  if (parsed.protocol !== "https:") throw new VoiceError(502, "VEED returned an invalid video address.");
  const response = await fetch(parsed, { signal: AbortSignal.timeout(120_000) });
  if (!response.ok || !response.body) throw new VoiceError(502, "The VEED video could not be downloaded. Your MP3 is still available.");
  const file = mediaFile(filename);
  let received = 0;
  const bound = new Transform({
    transform(chunk: Buffer, _encoding, callback) {
      received += chunk.length;
      callback(received > 200 * 1024 * 1024 ? new Error("Video exceeds storage limit") : null, chunk);
    },
  });
  try {
    await pipeline(Readable.fromWeb(response.body as never), bound, file.createWriteStream({
      resumable: false, contentType: "video/mp4", metadata: { cacheControl: "public, max-age=31536000, immutable" },
    }));
  } catch (error) {
    await file.delete({ ignoreNotFound: true }).catch(() => {});
    throw error;
  }
  if (!received) { await file.delete({ ignoreNotFound: true }); throw new Error("Empty video output"); }
}
