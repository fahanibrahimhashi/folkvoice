import { Router, type IRouter } from "express";
import { mediaFile } from "../lib/video/media-storage";
import { VoiceError } from "../lib/voice/errors";
import { videoErrorHandler } from "../lib/video/http-errors";

const router: IRouter = Router();
router.get("/media/:filename", async (req, res): Promise<void> => {
  const filename = String(req.params.filename);
  if (!/^[a-f0-9-]{36}\.(jpg|mp4)$/.test(filename)) throw new VoiceError(404, "Media not found.");
  const file = mediaFile(filename);
  const [exists] = await file.exists();
  if (!exists) throw new VoiceError(404, "Media not found.");
  const [metadata] = await file.getMetadata();
  const size = Number(metadata.size);
  let start = 0, end = size - 1;
  res.set({ "Content-Type": filename.endsWith(".jpg") ? "image/jpeg" : "video/mp4", "Cache-Control": "public, max-age=31536000, immutable", "Accept-Ranges": "bytes", "X-Content-Type-Options": "nosniff" });
  if (req.headers.range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
    if (!match || (!match[1] && !match[2])) { res.status(416).set("Content-Range", `bytes */${size}`).end(); return; }
    start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
    end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
    if (start > end || start >= size) { res.status(416).set("Content-Range", `bytes */${size}`).end(); return; }
    res.status(206).set("Content-Range", `bytes ${start}-${end}/${size}`);
  }
  res.set("Content-Length", String(end - start + 1));
  if (req.method === "HEAD") { res.end(); return; }
  const stream = file.createReadStream({ start, end });
  stream.on("error", () => { if (!res.headersSent) res.status(502).end(); else res.destroy(); });
  res.on("close", () => stream.destroy());
  stream.pipe(res);
});
router.use(videoErrorHandler);
export default router;
