import { and, eq, lte } from "drizzle-orm";
import { db, videoJobsTable } from "@workspace/db";
import { persistVideo } from "./media-storage";
import { veedFailure, veedRequest, type VeedJob } from "./veed";
import { VoiceError } from "../voice/errors";

export type VideoJob = typeof videoJobsTable.$inferSelect;
export async function failJob(job: VideoJob, message: string) {
  await db.update(videoJobsTable).set({ status: "FAILED", error: message, dedupeKey: `${job.dedupeKey}:failed:${job.id}` }).where(eq(videoJobsTable.id, job.id));
}
export async function applyVeedState(job: VideoJob, remote: VeedJob) {
  if (remote.status === "FAILED" || remote.status === "CANCELLED") {
    await failJob(job, veedFailure(remote.error?.code));
  } else if (remote.status === "COMPLETED") {
    const outputUrl = remote.result?.video?.url;
    if (!outputUrl) { await failJob(job, "VEED finished without a video. Your MP3 is still available."); return; }
    const filename = `${job.id}.mp4`;
    try {
      // VEED output URLs expire, so keep a durable copy in App Storage.
      await persistVideo(outputUrl, filename);
      await db.update(videoJobsTable).set({ status: "COMPLETED", videoFilename: filename, error: null }).where(eq(videoJobsTable.id, job.id));
    } catch {
      // Keep the provider job ID so another status check can retry the download.
      throw new VoiceError(502, "The video is rendered, but saving it failed. Check status again to retry saving; your MP3 is still available.");
    }
  }
}
export async function refreshVideoJob(job: VideoJob) {
  if (job.status !== "PROCESSING") return;
  if (Date.now() - job.createdAt.getTime() > 20 * 60_000) {
    await failJob(job, "Video generation exceeded 20 minutes. Your MP3 is still available."); return;
  }
  if (!job.veedJobId) {
    if (Date.now() - job.createdAt.getTime() > 90_000) await failJob(job, "The video submission was interrupted. It was not automatically submitted again; check VEED before retrying.");
    return;
  }
  // A durable lease prevents simultaneous browser tabs from polling/downloading twice.
  const claimed = await db.update(videoJobsTable).set({ pollAfter: new Date(Date.now() + 150_000) })
    .where(and(eq(videoJobsTable.id, job.id), eq(videoJobsTable.status, "PROCESSING"), lte(videoJobsTable.pollAfter, new Date()))).returning();
  if (!claimed.length) return;
  try {
    await applyVeedState(job, await veedRequest(job.veedJobId));
  } finally {
    await db.update(videoJobsTable).set({ pollAfter: new Date(Date.now() + 10_000) }).where(eq(videoJobsTable.id, job.id));
  }
}
