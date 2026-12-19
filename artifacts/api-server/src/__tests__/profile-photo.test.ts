import assert from "node:assert/strict";
import { inArray } from "drizzle-orm";
import { db, profileTable } from "@workspace/db";
import { RequestProfilePhotoUploadBody } from "@workspace/api-zod";
import {
  getOwnedProfilePhoto,
  hasExpectedProfilePhotoSignature,
  MAX_PROFILE_PHOTO_BYTES,
} from "../lib/profile-photo";

const userA = `profile_photo_test_a_${Date.now()}`;
const userB = `profile_photo_test_b_${Date.now()}`;

async function runTests() {
  try {
    assert.equal(RequestProfilePhotoUploadBody.safeParse({
      contentType: "image/jpeg",
      sizeBytes: 1,
    }).success, true);
    assert.equal(RequestProfilePhotoUploadBody.safeParse({
      contentType: "image/gif",
      sizeBytes: 1,
    }).success, false, "Unsupported image formats must be rejected");
    assert.equal(RequestProfilePhotoUploadBody.safeParse({
      contentType: "image/png",
      sizeBytes: MAX_PROFILE_PHOTO_BYTES + 1,
    }).success, false, "Files above the upload limit must be rejected");

    assert.equal(hasExpectedProfilePhotoSignature("image/jpeg", Buffer.from([0xff, 0xd8, 0xff])), true);
    assert.equal(hasExpectedProfilePhotoSignature("image/png", Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])), true);
    assert.equal(hasExpectedProfilePhotoSignature("image/webp", Buffer.from("RIFFxxxxWEBP")), true);
    assert.equal(hasExpectedProfilePhotoSignature("image/png", Buffer.from("not an image")), false);

    await db.insert(profileTable).values([
      { userId: userA, name: "Profile A", profileImagePath: "/objects/profile-a", profileImageContentType: "image/png", profileImageSizeBytes: 100 },
      { userId: userB, name: "Profile B", profileImagePath: "/objects/profile-b", profileImageContentType: "image/jpeg", profileImageSizeBytes: 200 },
    ]);
    assert.deepEqual(await getOwnedProfilePhoto(userA), {
      path: "/objects/profile-a",
      contentType: "image/png",
      sizeBytes: 100,
    });
    assert.deepEqual(await getOwnedProfilePhoto(userB), {
      path: "/objects/profile-b",
      contentType: "image/jpeg",
      sizeBytes: 200,
    });
    assert.equal(await getOwnedProfilePhoto(`${userA}-unknown`), null);

  } finally {
    await db.delete(profileTable).where(inArray(profileTable.userId, [userA, userB]));
  }
}

void runTests()
  .then(() => process.exit(0))
  .catch(async (error) => {
    await db.delete(profileTable).where(inArray(profileTable.userId, [userA, userB]));
    console.error(error);
    process.exit(1);
  });
