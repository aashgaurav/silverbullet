import { eq } from "drizzle-orm";
import { db, profileTable } from "@workspace/db";

export const MAX_PROFILE_PHOTO_BYTES = 5 * 1024 * 1024;
export const ALLOWED_PROFILE_PHOTO_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export function hasExpectedProfilePhotoSignature(contentType: string, header: Uint8Array): boolean {
  if (contentType === "image/jpeg") {
    return header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff;
  }
  if (contentType === "image/png") {
    return Buffer.from(header).subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  }
  return contentType === "image/webp"
    && Buffer.from(header).subarray(0, 4).toString("ascii") === "RIFF"
    && Buffer.from(header).subarray(8, 12).toString("ascii") === "WEBP";
}

export async function getOwnedProfilePhoto(userId: string) {
  const [photo] = await db.select({
    path: profileTable.profileImagePath,
    contentType: profileTable.profileImageContentType,
    sizeBytes: profileTable.profileImageSizeBytes,
  }).from(profileTable).where(eq(profileTable.userId, userId)).limit(1);
  return photo?.path && photo.contentType ? photo : null;
}
