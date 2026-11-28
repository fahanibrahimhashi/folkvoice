import { randomUUID } from "node:crypto";
import { Router, type IRouter, type Request, type RequestHandler } from "express";
import { and, eq, gt } from "drizzle-orm";
import sharp from "sharp";
import { db, portraitUploadsTable, storytellerTable } from "@workspace/db";
import { GetStorytellerResponse, RequestPortraitUploadBody, RequestPortraitUploadResponse, SaveStorytellerBody } from "@workspace/api-zod";
import { mediaFile, pendingPortraitFile, portraitUploadUrl } from "../lib/video/media-storage";
import { appOrigin } from "../lib/origin";
import { publicMediaOrigin } from "../lib/media-origin";
import { VoiceError } from "../lib/voice/errors";
import { videoErrorHandler } from "../lib/video/http-errors";

const router: IRouter = Router();
export function canManagePhoto(req: Request) {
  const owner = process.env.FOLKVOICE_OWNER_EMAIL?.trim().toLowerCase();
  return !!owner && !!req.user?.email && req.user.email.trim().toLowerCase() === owner;
}
const requireOwner: RequestHandler = (req, _res, next) => {
  if (!req.isAuthenticated()) throw new VoiceError(401, "Log in to manage the storyteller photo.");
  if (!canManagePhoto(req)) throw new VoiceError(403, "Only the configured owner can change the storyteller photo.");
  const origin = req.get("origin");
  if (origin && origin !== appOrigin(req)) throw new VoiceError(403, "Photo changes must be made from FolkVoice.");
  next();
};
export async function storytellerState(req: Request) {
  const [row] = await db.select().from(storytellerTable).where(eq(storytellerTable.id, 1));
  return GetStorytellerResponse.parse({
    photoUrl: row ? `${publicMediaOrigin(req)}/api/media/${row.photoFilename}` : null,
    canManage: canManagePhoto(req),
    ownerConfigured: !!process.env.FOLKVOICE_OWNER_EMAIL?.trim(),
  });
}
router.get("/storyteller", async (req, res): Promise<void> => {
  res.set("Cache-Control", "no-store").json(await storytellerState(req));
});
router.post("/storyteller/upload-url", requireOwner, async (req, res): Promise<void> => {
  const input = RequestPortraitUploadBody.safeParse(req.body);
  if (!input.success) throw new VoiceError(400, "Choose a JPEG, PNG or WebP portrait under 8 MB.");
  const id = randomUUID();
  const uploadUrl = await portraitUploadUrl(id);
  await db.insert(portraitUploadsTable).values({ id, userId: req.user!.id, ...input.data, expiresAt: new Date(Date.now() + 15 * 60_000) });
  res.set("Cache-Control", "no-store").json(RequestPortraitUploadResponse.parse({ uploadId: id, uploadUrl }));
});
router.post("/storyteller", requireOwner, async (req, res): Promise<void> => {
  const input = SaveStorytellerBody.safeParse(req.body);
  if (!input.success) throw new VoiceError(400, "This photo upload is invalid. Please select your portrait again.");
  const [draft] = await db.select().from(portraitUploadsTable).where(and(eq(portraitUploadsTable.id, input.data.uploadId), eq(portraitUploadsTable.userId, req.user!.id), gt(portraitUploadsTable.expiresAt, new Date())));
  if (!draft) throw new VoiceError(400, "This photo upload has expired. Please select your portrait again.");
  const source = pendingPortraitFile(draft.id);
  const [exists] = await source.exists();
  if (!exists) throw new VoiceError(400, "The photo has not finished uploading. Please try again.");
  const [metadata] = await source.getMetadata();
  const size = Number(metadata.size);
  if (size > 8 * 1024 * 1024 || size !== draft.size || metadata.contentType !== draft.contentType) {
    throw new VoiceError(400, "The uploaded photo does not match its size or format. Choose a portrait under 8 MB.");
  }
  // Bound the actual download even if someone overwrites a still-valid upload URL.
  const chunks: Buffer[] = [];
  let bytes = 0;
  for await (const chunk of source.createReadStream()) {
    bytes += chunk.length;
    if (bytes > 8 * 1024 * 1024) throw new VoiceError(400, "The portrait must be under 8 MB.");
    chunks.push(Buffer.from(chunk));
  }
  let portrait: Buffer;
  try {
    const image = sharp(Buffer.concat(chunks), { limitInputPixels: 40_000_000, animated: false });
    const info = await image.metadata();
    if (!["jpeg", "png", "webp"].includes(info.format ?? "") || !info.width || !info.height || info.width < 256 || info.height < 256 || (info.pages ?? 1) > 1) throw new Error("Invalid photo");
    portrait = await image.rotate().resize({ width: 2048, height: 2048, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 90 }).toBuffer();
  } catch { throw new VoiceError(400, "Use a readable, still JPEG, PNG or WebP portrait at least 256 × 256 pixels."); }
  const filename = `${randomUUID()}.jpg`;
  await mediaFile(filename).save(portrait, { resumable: false, contentType: "image/jpeg", metadata: { cacheControl: "public, max-age=31536000, immutable" } });
  await db.transaction(async tx => {
    // Consume once, so overlapping finalize requests cannot reuse an upload.
    const consumed = await tx.delete(portraitUploadsTable).where(eq(portraitUploadsTable.id, draft.id)).returning();
    if (!consumed.length) throw new VoiceError(409, "This photo upload was already saved. Refresh to see the current portrait.");
    await tx.insert(storytellerTable).values({ id: 1, photoFilename: filename, updatedBy: req.user!.id })
      .onConflictDoUpdate({ target: storytellerTable.id, set: { photoFilename: filename, updatedBy: req.user!.id, updatedAt: new Date() } });
  });
  await source.delete({ ignoreNotFound: true }).catch(() => req.log.warn("Could not remove temporary portrait upload"));
  res.set("Cache-Control", "no-store").json(await storytellerState(req));
});
router.use(videoErrorHandler);
export default router;
