import { Router, type IRouter } from "express";
import { and, asc, eq, gt, lte } from "drizzle-orm";
import {
  CompleteBodyPhotoUploadBody,
  CompleteBodyPhotoUploadParams,
  ListBodyPhotosResponse,
  ListBodyPhotosResponseItem,
  RequestBodyPhotoUploadBody,
} from "@workspace/api-zod";
import {
  bodyPhotoUploadIntentsTable,
  bodyPhotosTable,
  db,
} from "@workspace/db";
import { ObjectStorageService } from "../lib/objectStorage";
import { ObjectPermission } from "../lib/objectAcl";

const router: IRouter = Router();
const storage = new ObjectStorageService();
const MAX_PHOTO_BYTES = 10 * 1024 * 1024;
const ALLOWED_CONTENT_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

router.use("/body-photos", (req, res, next) => {
  if (req.appUser?.role !== "user") {
    res.status(403).json({ error: "Body photos are not available to administrators" });
    return;
  }
  next();
});

function serializePhoto(photo: typeof bodyPhotosTable.$inferSelect) {
  return ListBodyPhotosResponseItem.parse({
    id: photo.id,
    takenAt: photo.takenAt.toISOString(),
    place: photo.place ?? null,
    comments: photo.comments ?? null,
    contentType: photo.contentType,
    sizeBytes: photo.sizeBytes,
    imageUrl: `/api/body-photos/${photo.id}/image`,
    createdAt: photo.createdAt.toISOString(),
  });
}

router.get("/body-photos", async (req, res): Promise<void> => {
  const photos = await db.select().from(bodyPhotosTable)
    .where(eq(bodyPhotosTable.ownerId, req.appUser!.clerkUserId))
    .orderBy(asc(bodyPhotosTable.takenAt));
  res.json(ListBodyPhotosResponse.parse(photos.map(serializePhoto)));
});

router.post("/body-photos/upload-url", async (req, res): Promise<void> => {
  const parsed = RequestBodyPhotoUploadBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  if (!ALLOWED_CONTENT_TYPES.has(parsed.data.contentType) || parsed.data.sizeBytes > MAX_PHOTO_BYTES) {
    res.status(400).json({ error: "Use a JPEG, PNG, or WebP image no larger than 10 MB" });
    return;
  }

  try {
    await db.delete(bodyPhotoUploadIntentsTable)
      .where(lte(bodyPhotoUploadIntentsTable.expiresAt, new Date()));

    const uploadUrl = await storage.getObjectEntityUploadURL();
    const objectPath = storage.normalizeObjectEntityPath(uploadUrl);
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
    const [intent] = await db.insert(bodyPhotoUploadIntentsTable).values({
      ownerId: req.appUser!.clerkUserId,
      objectPath,
      contentType: parsed.data.contentType,
      expectedSizeBytes: parsed.data.sizeBytes,
      expiresAt,
    }).returning();

    res.status(201).json({
      uploadId: intent.id,
      uploadUrl,
      expiresAt: intent.expiresAt.toISOString(),
    });
  } catch {
    res.status(500).json({ error: "Could not prepare the private photo upload" });
  }
});

router.post("/body-photos/:uploadId/complete", async (req, res): Promise<void> => {
  const params = CompleteBodyPhotoUploadParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const parsed = CompleteBodyPhotoUploadBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [intent] = await db.select().from(bodyPhotoUploadIntentsTable).where(and(
    eq(bodyPhotoUploadIntentsTable.id, params.data.uploadId),
    eq(bodyPhotoUploadIntentsTable.ownerId, req.appUser!.clerkUserId),
    gt(bodyPhotoUploadIntentsTable.expiresAt, new Date()),
  )).limit(1);
  if (!intent) {
    res.status(404).json({ error: "Photo upload expired or was not found" });
    return;
  }

  try {
    const objectFile = await storage.getObjectEntityFile(intent.objectPath);
    const metadata = await objectFile.getMetadata();
    if (
      !metadata.size ||
      metadata.size !== intent.expectedSizeBytes ||
      metadata.size > MAX_PHOTO_BYTES ||
      metadata.contentType !== intent.contentType ||
      !ALLOWED_CONTENT_TYPES.has(intent.contentType)
    ) {
      res.status(400).json({ error: "Uploaded image did not match its reserved type and size" });
      return;
    }

    await storage.trySetObjectEntityAclPolicy(intent.objectPath, {
      owner: req.appUser!.clerkUserId,
      visibility: "private",
    });

    const [photo] = await db.transaction(async (tx) => {
      const [created] = await tx.insert(bodyPhotosTable).values({
        ownerId: req.appUser!.clerkUserId,
        objectPath: intent.objectPath,
        takenAt: new Date(parsed.data.takenAt),
        place: parsed.data.place ?? null,
        comments: parsed.data.comments ?? null,
        contentType: intent.contentType,
        sizeBytes: metadata.size!,
      }).returning();
      await tx.delete(bodyPhotoUploadIntentsTable)
        .where(eq(bodyPhotoUploadIntentsTable.id, intent.id));
      return [created];
    });

    res.status(201).json(serializePhoto(photo));
  } catch {
    res.status(500).json({ error: "Could not finish saving this photo" });
  }
});

router.get("/body-photos/:id/image", async (req, res): Promise<void> => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: "Invalid photo ID" });
    return;
  }

  const [photo] = await db.select().from(bodyPhotosTable).where(and(
    eq(bodyPhotosTable.id, id),
    eq(bodyPhotosTable.ownerId, req.appUser!.clerkUserId),
  )).limit(1);
  if (!photo) {
    res.status(404).json({ error: "Photo not found" });
    return;
  }

  try {
    const objectFile = await storage.getObjectEntityFile(photo.objectPath);
    const canRead = await storage.canAccessObjectEntity({
      userId: req.appUser!.clerkUserId,
      objectFile,
      requestedPermission: ObjectPermission.READ,
    });
    if (!canRead) {
      res.status(404).json({ error: "Photo not found" });
      return;
    }

    const metadata = await objectFile.getMetadata();
    res.setHeader("Content-Type", photo.contentType);
    res.setHeader("Content-Length", String(metadata.size ?? photo.sizeBytes));
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    objectFile.createReadStream().on("error", () => {
      if (!res.headersSent) res.status(500).end();
      else res.destroy();
    }).pipe(res);
  } catch {
    res.status(404).json({ error: "Photo not found" });
  }
});

export default router;
