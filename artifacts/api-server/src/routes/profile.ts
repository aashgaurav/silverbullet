import { Router, type IRouter } from "express";
import { and, eq, gt, lte, sql } from "drizzle-orm";
import { db, profilePhotoUploadIntentsTable, profileTable } from "@workspace/db";
import { calculateAge } from "@workspace/body-composition";
import {
  CompleteProfilePhotoUploadBody,
  CompleteProfilePhotoUploadParams,
  CompleteProfilePhotoUploadResponse,
  UpdateProfileBody,
  GetProfileResponse,
  RequestProfilePhotoUploadBody,
  RequestProfilePhotoUploadResponse,
} from "@workspace/api-zod";
import { isValidIanaTimezone } from "../lib/timezone";
import { ObjectStorageService } from "../lib/objectStorage";
import { ObjectPermission } from "../lib/objectAcl";
import { legacyUnitDefaults, resolveProfileUnitPreferences } from "../lib/profile-unit-preferences";
import {
  ALLOWED_PROFILE_PHOTO_TYPES,
  getOwnedProfilePhoto,
  hasExpectedProfilePhotoSignature,
  MAX_PROFILE_PHOTO_BYTES,
} from "../lib/profile-photo";

const router: IRouter = Router();
const storage = new ObjectStorageService();
const PROFILE_PHOTO_IMAGE_URL = "/api/profile/photo/image";

async function bestEffortDeleteObject(objectPath: string | null | undefined): Promise<void> {
  if (!objectPath) return;
  try {
    await storage.deleteObjectEntity(objectPath);
  } catch {
    // The database reference is authoritative; a failed cleanup leaves a private orphan.
  }
}

async function hasExpectedImageSignature(
  objectFile: Awaited<ReturnType<ObjectStorageService["getObjectEntityFile"]>>,
  contentType: string,
): Promise<boolean> {
  const stream = objectFile.createReadStream();
  let header = Buffer.alloc(0);
  try {
    for await (const chunk of stream) {
      header = Buffer.concat([header, Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)]);
      if (header.length >= 12) {
        stream.destroy();
        break;
      }
    }
  } finally {
    stream.destroy();
  }
  return hasExpectedProfilePhotoSignature(contentType, header);
}

export async function ensureProfile(userId: string) {
  const [existing] = await db.select().from(profileTable).where(eq(profileTable.userId, userId)).limit(1);
  if (existing) {
    const defaults = legacyUnitDefaults(existing.unitSystem);
    if (existing.weightUnit && existing.distanceUnit && existing.bodyMeasurementUnit) return existing;
    const [migrated] = await db.update(profileTable).set({
      weightUnit: sql`coalesce(${profileTable.weightUnit}, ${defaults.weightUnit})`,
      distanceUnit: sql`coalesce(${profileTable.distanceUnit}, ${defaults.distanceUnit})`,
      bodyMeasurementUnit: sql`coalesce(${profileTable.bodyMeasurementUnit}, ${defaults.bodyMeasurementUnit})`,
    }).where(eq(profileTable.id, existing.id)).returning();
    return migrated ?? existing;
  }

  const [created] = await db.insert(profileTable).values({
    userId,
    name: "User",
    dailyCalorieGoal: 2000,
    proteinGoal: 150,
    carbsGoal: 200,
    fatGoal: 65,
    unitSystem: "metric",
    weightUnit: "kg",
    distanceUnit: "km",
    bodyMeasurementUnit: "cm",
    timezone: "UTC",
    theme: "system",
    defaultSets: 3,
    defaultReps: 10,
    defaultRestSeconds: 90,
  }).returning();
  return created;
}

function serializeProfile(profile: typeof profileTable.$inferSelect) {
  const birthDate = profile.dateOfBirth;
  const calculatedAge = birthDate ? calculateAge(birthDate) : profile.age ?? null;
  const legacyDefaults = legacyUnitDefaults(profile.unitSystem);
  const weightUnit = profile.weightUnit ?? legacyDefaults.weightUnit;
  return {
    id: profile.id,
    name: profile.name,
    age: calculatedAge,
    dateOfBirth: birthDate ?? null,
    biologicalSex: profile.biologicalSex === "male" || profile.biologicalSex === "female" ? profile.biologicalSex : null,
    gender: profile.gender ?? null,
    heightCm: profile.heightCm ?? null,
    weightGoal: profile.weightGoal ?? null,
    dailyCalorieGoal: profile.dailyCalorieGoal,
    proteinGoal: profile.proteinGoal,
    carbsGoal: profile.carbsGoal,
    fatGoal: profile.fatGoal,
    unitSystem: weightUnit === "lb" ? "imperial" as const : "metric" as const,
    weightUnit,
    distanceUnit: profile.distanceUnit ?? legacyDefaults.distanceUnit,
    bodyMeasurementUnit: profile.bodyMeasurementUnit ?? legacyDefaults.bodyMeasurementUnit,
    timezone: profile.timezone || "UTC",
    theme: profile.theme as "light" | "dark" | "system",
    defaultSets: profile.defaultSets ?? 3,
    defaultReps: profile.defaultReps ?? 10,
    defaultRestSeconds: profile.defaultRestSeconds ?? 90,
    profileImageUrl: profile.profileImagePath ? PROFILE_PHOTO_IMAGE_URL : null,
  };
}

router.get("/profile", async (req, res): Promise<void> => {
  const profile = await ensureProfile(req.appUser!.clerkUserId);
  res.json(GetProfileResponse.parse(serializeProfile(profile)));
});

router.post("/profile/photo/upload-url", async (req, res): Promise<void> => {
  const parsed = RequestProfilePhotoUploadBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  if (
    !ALLOWED_PROFILE_PHOTO_TYPES.has(parsed.data.contentType)
    || parsed.data.sizeBytes <= 0
    || parsed.data.sizeBytes > MAX_PROFILE_PHOTO_BYTES
  ) {
    res.status(400).json({ error: "Choose a JPEG, PNG, or WebP image no larger than 5 MB" });
    return;
  }

  try {
    await db.delete(profilePhotoUploadIntentsTable)
      .where(lte(profilePhotoUploadIntentsTable.expiresAt, new Date()));
    const uploadUrl = await storage.getObjectEntityUploadURL();
    const objectPath = storage.normalizeObjectEntityPath(uploadUrl);
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
    const [intent] = await db.insert(profilePhotoUploadIntentsTable).values({
      ownerId: req.appUser!.clerkUserId,
      objectPath,
      contentType: parsed.data.contentType,
      expectedSizeBytes: parsed.data.sizeBytes,
      expiresAt,
    }).returning();
    res.status(201).json(RequestProfilePhotoUploadResponse.parse({
      uploadId: intent.id,
      uploadUrl,
      expiresAt: intent.expiresAt.toISOString(),
    }));
  } catch {
    res.status(500).json({ error: "Could not prepare the private profile photo upload" });
  }
});

router.post("/profile/photo/:uploadId/complete", async (req, res): Promise<void> => {
  const params = CompleteProfilePhotoUploadParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const parsed = CompleteProfilePhotoUploadBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const userId = req.appUser!.clerkUserId;
  const [intent] = await db.select().from(profilePhotoUploadIntentsTable).where(and(
    eq(profilePhotoUploadIntentsTable.id, params.data.uploadId),
    eq(profilePhotoUploadIntentsTable.ownerId, userId),
    gt(profilePhotoUploadIntentsTable.expiresAt, new Date()),
  )).limit(1);
  if (!intent) {
    res.status(404).json({ error: "Profile photo upload expired or was not found" });
    return;
  }

  try {
    const objectFile = await storage.getObjectEntityFile(intent.objectPath);
    const metadata = await objectFile.getMetadata();
    if (
      !metadata.size
      || metadata.size !== intent.expectedSizeBytes
      || metadata.size > MAX_PROFILE_PHOTO_BYTES
      || metadata.contentType !== intent.contentType
      || !ALLOWED_PROFILE_PHOTO_TYPES.has(intent.contentType)
      || !(await hasExpectedImageSignature(objectFile, intent.contentType))
    ) {
      res.status(400).json({ error: "Uploaded image did not match its reserved image type and size" });
      return;
    }

    await storage.trySetObjectEntityAclPolicy(intent.objectPath, {
      owner: userId,
      visibility: "private",
    });
    const previous = await ensureProfile(userId);
    const [profile] = await db.transaction(async (tx) => {
      const [updated] = await tx.update(profileTable).set({
        profileImagePath: intent.objectPath,
        profileImageContentType: intent.contentType,
        profileImageSizeBytes: metadata.size!,
        updatedAt: new Date(),
      }).where(and(eq(profileTable.id, previous.id), eq(profileTable.userId, userId))).returning();
      if (!updated) throw new Error("Could not save profile photo");
      await tx.delete(profilePhotoUploadIntentsTable)
        .where(eq(profilePhotoUploadIntentsTable.id, intent.id));
      return [updated];
    });
    res.json(CompleteProfilePhotoUploadResponse.parse(serializeProfile(profile)));
    if (previous.profileImagePath && previous.profileImagePath !== intent.objectPath) {
      void bestEffortDeleteObject(previous.profileImagePath);
    }
  } catch {
    res.status(500).json({ error: "Could not finish saving this profile photo" });
  }
});

router.delete("/profile/photo", async (req, res): Promise<void> => {
  const userId = req.appUser!.clerkUserId;
  const existing = await ensureProfile(userId);
  const [updated] = await db.update(profileTable).set({
    profileImagePath: null,
    profileImageContentType: null,
    profileImageSizeBytes: null,
    updatedAt: new Date(),
  }).where(and(eq(profileTable.id, existing.id), eq(profileTable.userId, userId))).returning();
  if (!updated) {
    res.status(500).json({ error: "Could not remove profile photo" });
    return;
  }
  res.sendStatus(204);
  if (existing.profileImagePath) void bestEffortDeleteObject(existing.profileImagePath);
});

router.get("/profile/photo/image", async (req, res): Promise<void> => {
  const userId = req.appUser!.clerkUserId;
  const photo = await getOwnedProfilePhoto(userId);
  if (!photo?.path || !photo.contentType) {
    res.status(404).json({ error: "Profile photo not found" });
    return;
  }
  try {
    const objectFile = await storage.getObjectEntityFile(photo.path);
    const canRead = await storage.canAccessObjectEntity({
      userId,
      objectFile,
      requestedPermission: ObjectPermission.READ,
    });
    if (!canRead) {
      res.status(404).json({ error: "Profile photo not found" });
      return;
    }
    const metadata = await objectFile.getMetadata();
    res.setHeader("Content-Type", photo.contentType);
    res.setHeader("Content-Length", String(metadata.size ?? photo.sizeBytes ?? 0));
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    objectFile.createReadStream().on("error", () => {
      if (!res.headersSent) res.status(500).end();
      else res.destroy();
    }).pipe(res);
  } catch {
    res.status(404).json({ error: "Profile photo not found" });
  }
});

router.patch("/profile", async (req, res): Promise<void> => {
  const parsed = UpdateProfileBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  if (parsed.data.timezone !== undefined && !isValidIanaTimezone(parsed.data.timezone)) {
    res.status(400).json({ error: "Invalid IANA timezone. Use a valid zone such as Asia/Kolkata or America/New_York." });
    return;
  }

  const userId = req.appUser!.clerkUserId;
  const existing = await ensureProfile(userId);
  const updateData: Record<string, unknown> = { updatedAt: new Date() };
  const fields = ["name", "age", "dateOfBirth", "biologicalSex", "gender", "heightCm", "weightGoal", "dailyCalorieGoal", "proteinGoal", "carbsGoal", "fatGoal", "timezone", "theme", "defaultSets", "defaultReps", "defaultRestSeconds"] as const;
  for (const field of fields) {
    if ((parsed.data as Record<string, unknown>)[field] !== undefined) {
      updateData[field] = (parsed.data as Record<string, unknown>)[field];
    }
  }
  Object.assign(updateData, resolveProfileUnitPreferences(existing, parsed.data));

  const [profile] = await db.update(profileTable).set(updateData).where(
    and(eq(profileTable.id, existing.id), eq(profileTable.userId, userId)),
  ).returning();

  res.json(GetProfileResponse.parse(serializeProfile(profile)));
});

export default router;
