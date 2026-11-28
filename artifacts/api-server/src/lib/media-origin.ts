import type { Request } from "express";
import { appOrigin } from "./origin";
import { VoiceError } from "./voice/errors";

// Set this to the verified publishing URL when preview requests should also
// reference published media. Never use REPLIT_DEV_DOMAIN as a production URL.
export function publicMediaOrigin(req: Request) {
  const configured = process.env.FOLKVOICE_PUBLIC_ORIGIN?.trim();
  if (!configured) return appOrigin(req);
  let url: URL;
  try { url = new URL(configured); } catch { throw new VoiceError(503, "The published media origin is not configured correctly."); }
  if (url.protocol !== "https:" || url.hostname.endsWith(".replit.dev") || url.hostname === "localhost" || url.username || url.password || url.pathname !== "/" || url.search || url.hash) {
    throw new VoiceError(503, "The published media origin must be a public HTTPS origin, not a development URL.");
  }
  return url.origin;
}

export function veedMediaOrigin(req: Request) {
  const origin = publicMediaOrigin(req);
  const url = new URL(origin);
  if (url.protocol !== "https:" || url.hostname.endsWith(".replit.dev") ||
      (!process.env.FOLKVOICE_PUBLIC_ORIGIN?.trim() && !url.hostname.endsWith(".replit.app"))) {
    throw new VoiceError(503, "Publish FolkVoice publicly first, then open the published app to generate video. VEED cannot use development media URLs. Your MP3 is still available.");
  }
  return origin;
}
