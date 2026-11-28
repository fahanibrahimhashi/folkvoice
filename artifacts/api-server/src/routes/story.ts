import { Router, type IRouter, type Request, type Response } from "express";
import { rateLimit } from "express-rate-limit";
import { FindStoryBody, FindStoryResponse } from "@workspace/api-zod";
import { tellStory } from "../lib/story/storyteller";
import { VoiceError } from "../lib/voice/errors";

const router: IRouter = Router();
const storyLimit = rateLimit({
  windowMs: 15 * 60_000, limit: 25, standardHeaders: "draft-8", legacyHeaders: false,
  message: { error: "Too many tale lookups. Please wait before trying again. No narration or video was requested." },
});
let active = 0;
async function handleStory(req: Request, res: Response, streaming: boolean): Promise<void> {
  const body = FindStoryBody.safeParse(req.body);
  if (!body.success || !body.data.transcript.trim()) {
    res.status(400).json({ error: "Describe the folktale in 1–5,000 characters." }); return;
  }
  if (active >= 3) {
    res.status(503).json({ error: "The storyteller is busy with other tales. Please try again shortly; no narration or video was requested." }); return;
  }
  active++;
  const controller = new AbortController();
  res.on("close", () => { if (!res.writableEnded) controller.abort(); });
  let heartbeat: ReturnType<typeof setInterval> | undefined;
  const send = (event: unknown) => {
    if (!controller.signal.aborted && !res.writableEnded) res.write(`data: ${JSON.stringify(event)}\n\n`);
  };
  try {
    if (streaming) {
      res.set({ "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache, no-transform", "Connection": "keep-alive", "X-Accel-Buffering": "no" });
      res.flushHeaders();
      heartbeat = setInterval(() => { if (!controller.signal.aborted) res.write(": keepalive\n\n"); }, 10_000);
      heartbeat.unref();
    } else res.set("Cache-Control", "no-store");
    for await (const event of tellStory(body.data, controller.signal)) {
      if (controller.signal.aborted) return;
      if (event.type === "result") {
        const story = FindStoryResponse.parse(event.story);
        if (streaming) send({ type: "result", story });
        else res.json(story);
      } else if (streaming) send(event);
    }
  } catch (error) {
    if (controller.signal.aborted) return;
    const status = error instanceof VoiceError ? error.status : 502;
    const message = error instanceof VoiceError ? error.message : "The AI storyteller could not finish this lookup. Please try again; no narration or video was requested.";
    req.log.warn({ source: "ai_storyteller", status, errorName: error instanceof Error ? error.name : "UnknownError" }, "Story lookup stopped without generating speech or video");
    if (streaming && res.headersSent) send({ type: "error", error: message });
    else res.status(status).json({ error: message });
  } finally {
    active--;
    if (heartbeat) clearInterval(heartbeat);
    if (streaming && !res.writableEnded) res.end();
  }
}
router.post("/story", storyLimit, (req, res) => handleStory(req, res, false));
router.post("/story/stream", storyLimit, (req, res) => handleStory(req, res, true));
export default router;
