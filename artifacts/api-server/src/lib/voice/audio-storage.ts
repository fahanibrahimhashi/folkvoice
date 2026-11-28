import { randomUUID } from "node:crypto";
import { Storage } from "@google-cloud/storage";

// Replit sidecar authentication, identical to the App Storage template.
const REPLIT_SIDECAR_ENDPOINT = "http://127.0.0.1:1106";
export const storage = new Storage({
  credentials: {
    audience: "replit",
    subject_token_type: "access_token",
    token_url: `${REPLIT_SIDECAR_ENDPOINT}/token`,
    type: "external_account",
    credential_source: {
      url: `${REPLIT_SIDECAR_ENDPOINT}/credential`,
      format: { type: "json", subject_token_field_name: "access_token" },
    },
    universe_domain: "googleapis.com",
  },
  projectId: "",
});

function publicAudioDirectory() {
  const root = process.env.PUBLIC_OBJECT_SEARCH_PATHS?.split(",")[0]?.trim();
  if (!root) throw new Error("Public App Storage is not configured");
  const [bucket, ...parts] = root.replace(/^\/+/, "").split("/");
  if (!bucket) throw new Error("Public App Storage bucket is not configured");
  return { bucket, prefix: [...parts, "folkvoice-audio"].join("/") };
}

export function publicAudioFile(filename: string) {
  const { bucket, prefix } = publicAudioDirectory();
  return storage.bucket(bucket).file(`${prefix}/${filename}`);
}

export async function saveNarration(audio: Buffer) {
  const filename = `${randomUUID()}.mp3`;
  const file = publicAudioFile(filename);
  await file.save(audio, {
    resumable: false,
    contentType: "audio/mpeg",
    metadata: { cacheControl: "public, max-age=31536000, immutable" },
  });
  return { filename, objectPath: `/${file.bucket.name}/${file.name}` };
}
