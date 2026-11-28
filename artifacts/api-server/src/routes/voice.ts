import { Router, type IRouter, type ErrorRequestHandler } from "express";
import multer from "multer";
import { rateLimit } from "express-rate-limit";
import { GetPublicAudioParams, SynthesizeSpeechBody, SynthesizeSpeechResponse, TranscribeAudioResponse } from "@workspace/api-zod";
import { VoiceError } from "../lib/voice/errors";
import { narrateText, storyteller, transcribeRecording } from "../lib/voice/elevenlabs";
import { publicAudioFile, saveNarration } from "../lib/voice/audio-storage";
import { publicMediaOrigin } from "../lib/media-origin";

const router: IRouter = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024, files: 1, fields: 0, parts: 1 },
});
const voiceLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Too many voice requests. Please wait a few minutes before trying again." },
});

// Preserve the browser's actual container; do not rename MP4/AAC bytes as WebM.
function recordingFormat(buffer: Buffer, declaredType: string) {
  const mime = declaredType.split(";")[0]?.toLowerCase();
  if (buffer.length >= 12 && buffer.toString("ascii", 4, 8) === "ftyp") return { mime: "audio/mp4", ext: "m4a" };
  if (buffer.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]))) return { mime: "audio/webm", ext: "webm" };
  if (buffer.toString("ascii", 0, 4) === "OggS") return { mime: "audio/ogg", ext: "ogg" };
  if (buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WAVE") return { mime: "audio/wav", ext: "wav" };
  if (mime === "audio/aac" && buffer[0] === 0xff && ((buffer[1] ?? 0) & 0xf6) === 0xf0) return { mime, ext: "aac" };
  if (mime === "audio/mpeg" && (buffer.toString("ascii", 0, 3) === "ID3" || (buffer[0] === 0xff && ((buffer[1] ?? 0) & 0xe0) === 0xe0))) return { mime, ext: "mp3" };
  throw new VoiceError(415, "Unsupported recording format. Please use Safari or Chrome, or type your text instead.");
}

router.post("/transcribe", voiceLimit, upload.single("audio"), async (req, res): Promise<void> => {
  res.setHeader("Cache-Control", "no-store");
  if (!req.file?.buffer.length) throw new VoiceError(400, "Please record some audio first.");
  const format = recordingFormat(req.file.buffer, req.file.mimetype);
  const result = await transcribeRecording(req.file.buffer, format.mime, format.ext);
  res.json(TranscribeAudioResponse.parse(result));
});

router.post("/tts", voiceLimit, async (req, res): Promise<void> => {
  res.setHeader("Cache-Control", "no-store");
  const parsed = SynthesizeSpeechBody.safeParse(req.body);
  if (!parsed.success || !parsed.data.text.trim()) {
    throw new VoiceError(400, "Enter between 1 and 5,000 characters to narrate.");
  }
  const audio = await narrateText(parsed.data.text.trim());
  const { filename, objectPath } = await saveNarration(audio);
  const url = `${publicMediaOrigin(req)}/api/audio/${filename}`;
  res.json(SynthesizeSpeechResponse.parse({ url, objectPath, voiceName: storyteller.name, contentType: "audio/mpeg" }));
});

// These generated MP3s are intentionally public, without expiring signed URLs.
router.get("/audio/:filename", async (req, res): Promise<void> => {
  const params = GetPublicAudioParams.safeParse(req.params);
  if (!params.success || !/^[a-f0-9-]{36}\.mp3$/.test(params.data.filename)) {
    throw new VoiceError(404, "Audio not found.");
  }
  const file = publicAudioFile(params.data.filename);
  const [exists] = await file.exists();
  if (!exists) throw new VoiceError(404, "Audio not found.");
  const [metadata] = await file.getMetadata();
  const size = Number(metadata.size);
  res.set({
    "Content-Type": "audio/mpeg",
    "Cache-Control": "public, max-age=31536000, immutable",
    "Accept-Ranges": "bytes",
    "Content-Disposition": `inline; filename="${params.data.filename}"`,
    "X-Content-Type-Options": "nosniff",
  });
  let start = 0;
  let end = size - 1;
  if (req.headers.range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
    if (!match || (!match[1] && !match[2])) {
      res.status(416).set("Content-Range", `bytes */${size}`).end(); return;
    }
    start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
    end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
    if (start > end || start >= size) {
      res.status(416).set("Content-Range", `bytes */${size}`).end(); return;
    }
    res.status(206).set("Content-Range", `bytes ${start}-${end}/${size}`);
  }
  res.set("Content-Length", String(end - start + 1));
  if (req.method === "HEAD") { res.end(); return; }
  const stream = file.createReadStream({ start, end });
  stream.on("error", () => {
    req.log.error("Public audio stream failed");
    if (!res.headersSent) res.status(502).end(); else res.destroy();
  });
  res.on("close", () => stream.destroy());
  stream.pipe(res);
});

const voiceErrorHandler: ErrorRequestHandler = (error, req, res, next) => {
  if (res.headersSent) { next(error); return; }
  if (error instanceof VoiceError) {
    res.status(error.status).json({ error: error.message }); return;
  }
  if (error instanceof multer.MulterError) {
    res.status(error.code === "LIMIT_FILE_SIZE" ? 413 : 400).json({
      error: error.code === "LIMIT_FILE_SIZE" ? "Recording is too large. Keep it under 20 MB." : "Send one recording in the audio field.",
    }); return;
  }
  req.log.error({ errorName: error instanceof Error ? error.name : "UnknownError" }, "Voice request failed");
  res.status(502).json({ error: "Audio processing or storage failed. Please try again." });
};
router.use(voiceErrorHandler);

export default router;
