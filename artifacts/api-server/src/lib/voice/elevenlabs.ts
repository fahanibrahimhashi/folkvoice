import { ReplitConnectors } from "@replit/connectors-sdk";
import { VoiceError } from "./errors";
import { storytellerVoice } from "./settings";

const connectors = new ReplitConnectors();

export const storyteller = storytellerVoice;

async function request(path: string, options: { body: FormData | object; headers?: Record<string, string> }) {
  let response: Response;
  try {
    response = await connectors.proxy("elevenlabs", path, {
      method: "POST",
      ...options,
      signal: AbortSignal.timeout(90_000),
    });
  } catch (error) {
    if (error instanceof Error && /timeout|abort/i.test(error.name)) {
      throw new VoiceError(502, "ElevenLabs took too long. Please try again.");
    }
    throw new VoiceError(502, "Could not reach ElevenLabs. Please try again.");
  }
  if (!response.ok) {
    // Never expose provider response bodies, credentials, or submitted text.
    if (response.status === 401 || response.status === 403) {
      throw new VoiceError(502, "ElevenLabs access was denied. Check the connected account’s permissions.");
    }
    if (response.status === 429 || response.status === 402) {
      throw new VoiceError(502, "ElevenLabs usage or request limit reached. Check the account’s quota and try again later.");
    }
    if (response.status === 400 || response.status === 422) {
      throw new VoiceError(400, "ElevenLabs could not process this input. Try a new recording or shorter text.");
    }
    throw new VoiceError(502, "ElevenLabs could not process this request. Please try again.");
  }
  return response;
}

export async function transcribeRecording(buffer: Buffer, mimeType: string, extension: string) {
  const form = new FormData();
  form.set("model_id", "scribe_v1");
  form.set("file", new Blob([new Uint8Array(buffer)], { type: mimeType }), `recording.${extension}`);
  form.set("tag_audio_events", "false");
  form.set("diarize", "false");
  const response = await request("/v1/speech-to-text", { body: form });
  const result = await response.json() as { text?: string; language_code?: string };
  if (typeof result.text !== "string") {
    throw new VoiceError(502, "ElevenLabs returned an invalid transcript. Please try again.");
  }
  return { text: result.text.trim(), languageCode: result.language_code ?? "und" };
}

export async function narrateText(text: string) {
  const response = await request(`/v1/text-to-speech/${storyteller.id}?output_format=mp3_44100_128`, {
    headers: { Accept: "audio/mpeg" },
    body: {
      text,
      model_id: "eleven_multilingual_v2",
      voice_settings: storyteller.settings,
    },
  });
  if (!response.headers.get("content-type")?.startsWith("audio/")) {
    throw new VoiceError(502, "ElevenLabs returned an unexpected audio response.");
  }
  const audio = Buffer.from(await response.arrayBuffer());
  if (!audio.length) throw new VoiceError(502, "ElevenLabs returned empty audio. Please try again.");
  return audio;
}
