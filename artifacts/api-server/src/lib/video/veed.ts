import { VoiceError } from "../voice/errors";
import { logger } from "../logger";

export interface VeedJob {
  job_id: string;
  status: "PROCESSING" | "COMPLETED" | "FAILED" | "CANCELLED";
  result?: { video?: { url?: string } };
  error?: { code?: string; message?: string; details?: unknown };
}

export function veedFailure(code?: string) {
  const messages: Record<string, string> = {
    insufficient_credits: "VEED has insufficient credits. Your MP3 is still available.",
    content_moderation: "VEED could not animate this portrait under its content rules. Use a photo you have permission to animate.",
    invalid_file: "VEED could not read the portrait or audio. Try a clear JPEG portrait and a shorter narration.",
    audio_too_long: "This narration is too long for VEED. Try a shorter telling; your MP3 is still available.",
    transload_failed: "VEED could not access the public photo or MP3. Your audio is still available.",
    input_validation: "VEED could not use the supplied photo or audio. Try a clear, front-facing portrait.",
    timeout: "VEED took too long to animate this telling. Your MP3 is still available.",
  };
  return messages[code ?? ""] ?? "VEED could not animate your storyteller. Your MP3 is still available.";
}
export async function veedRequest(jobId?: string, input?: { image_url: string; audio_url: string }): Promise<VeedJob> {
  const apiKey = process.env.VEED_API_KEY;
  if (!apiKey) throw new VoiceError(503, "Video generation is not configured. Your MP3 is still available.");
  const endpoint = `https://api.veed.io/v1/fabric-1.0${jobId ? `/${encodeURIComponent(jobId)}` : ""}`;
  let requestBody: string | undefined;
  if (!jobId) {
    if (!input) throw new VoiceError(400, "A public portrait and narration URL are required.");
    for (const field of ["image_url", "audio_url"] as const) {
      const value = input[field];
      let url: URL;
      try { url = new URL(value); } catch { throw new VoiceError(400, `${field} must be a full public HTTPS URL.`); }
      if (url.protocol !== "https:" || !url.hostname || url.username || url.password || url.hash) {
        throw new VoiceError(400, `${field} must be a full public HTTPS URL without credentials.`);
      }
    }
    // Serialize once: the log and the actual HTTP body are identical.
    requestBody = JSON.stringify({ image_url: input.image_url, audio_url: input.audio_url, resolution: "480p" });
    logger.info({ source: "veed", method: "POST", url: endpoint, requestBody }, "Submitting exact VEED Fabric request JSON");
  }
  const response = await fetch(endpoint, {
    method: jobId ? "GET" : "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", "X-Veed-Store-IO": "0" },
    ...(requestBody ? { body: requestBody } : {}),
    signal: AbortSignal.timeout(30_000),
  });
  const responseText = await response.text();
  let payload: { data?: VeedJob };
  try { payload = JSON.parse(responseText); } catch { payload = {}; }
  const job = payload?.data;
  const failed = !response.ok || job?.status === "FAILED" || job?.status === "CANCELLED";
  if (failed) {
    logger.warn({
      source: "veed", method: jobId ? "GET" : "POST", url: endpoint,
      httpStatus: response.status, jobId: job?.job_id ?? jobId,
      responseBody: responseText.replaceAll(apiKey, "[REDACTED]"),
    }, "VEED returned an error; complete response body");
  } else {
    // Keep expiring/signed output links out of logs on successful renders.
    logger.info({
      source: "veed", method: jobId ? "GET" : "POST", httpStatus: response.status,
      jobId: job?.job_id, status: job?.status,
      ...(!jobId && job?.status === "PROCESSING" ? { responseBody: responseText.replaceAll(apiKey, "[REDACTED]") } : {}),
    }, "VEED API response");
  }
  if (!response.ok) {
    if (response.status === 401 || response.status === 403) throw new VoiceError(502, "VEED access was denied. Check the configured API key and Fabric model access. Your MP3 is still available.");
    if (response.status === 402) throw new VoiceError(502, veedFailure("insufficient_credits"));
    if (response.status === 429) throw new VoiceError(503, "VEED is busy or its request limit was reached. Check status again shortly; your MP3 is still available.");
    throw new VoiceError(502, "VEED could not process the video request. Your MP3 is still available.");
  }
  if (!job || !/^[a-f0-9-]{36}$/i.test(job.job_id) || !["PROCESSING", "COMPLETED", "FAILED", "CANCELLED"].includes(job.status)) {
    throw new VoiceError(502, "VEED returned an unexpected job response. Your MP3 is still available.");
  }
  return job;
}
