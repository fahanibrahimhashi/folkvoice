import type { ErrorRequestHandler } from "express";
import { VoiceError } from "../voice/errors";

export const videoErrorHandler: ErrorRequestHandler = (error, req, res, next) => {
  if (res.headersSent) { next(error); return; }
  if (error instanceof VoiceError) { res.status(error.status).json({ error: error.message }); return; }
  req.log.error({ errorName: error instanceof Error ? error.name : "UnknownError" }, "Storyteller request failed");
  res.status(502).json({ error: "The photo or video request could not be completed. Your MP3 is still available." });
};
