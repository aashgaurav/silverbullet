import assert from "node:assert/strict";
import { inArray } from "drizzle-orm";
import { db, gymProfilesTable } from "@workspace/db";
import {
  CreateGymProfileBody,
  ListGymProfilesResponse,
} from "@workspace/api-zod";
import {
  createGymProfileForUser,
  deleteGymProfileForUser,
  GymProfileConflictError,
  GymProfileNotFoundError,
  listGymProfilesForUser,
  updateGymProfileForUser,
} from "../lib/gym-profiles";

const firstUserId = `gym_profile_test_a_${Date.now()}`;
const secondUserId = `gym_profile_test_b_${Date.now()}`;

async function runTests() {
  const invalidWeight = CreateGymProfileBody.safeParse({
    name: "Home",
    equipmentItems: [{
      equipmentType: "plate",
      label: "Weight Plate",
      quantity: 2,
      weightKg: 0,
      details: null,
    }],
  });
  assert.equal(invalidWeight.success, false, "Equipment weights must be positive");

  const first = await createGymProfileForUser(firstUserId, {
    name: "Home Gym",
    isDefault: true,
    equipmentItems: [{
      equipmentType: "plate",
      label: "Weight Plate",
      quantity: 4,
      weightKg: 20,
      details: null,
    }],
  });
  const sameNameForOtherUser = await createGymProfileForUser(secondUserId, {
    name: "Home Gym",
    equipmentItems: [{
      equipmentType: "dumbbell",
      label: "Adjustable dumbbell",
      quantity: 2,
      weightKg: 12.5,
      details: "Pair",
    }],
  });

  assert.equal(first.isDefault, true);
  assert.equal(first.equipmentItems[0].weightKg, 20);
  assert.equal(first.equipmentItems[0].quantity, 4);
  assert.equal(sameNameForOtherUser.equipmentItems[0].weightKg, 12.5);
  assert.equal(
    ListGymProfilesResponse.safeParse(await listGymProfilesForUser(firstUserId)).success,
    true,
    "Persisted profiles must match the public response contract",
  );

  assert.equal((await listGymProfilesForUser(secondUserId)).some((profile) => profile.id === first.id), false);
  await assert.rejects(
    createGymProfileForUser(firstUserId, { name: "home gym", equipmentItems: [] }),
    GymProfileConflictError,
    "Profile names are unique without regard to case within one account",
  );

  const office = await createGymProfileForUser(firstUserId, {
    name: "Office Gym",
    isDefault: true,
    equipmentItems: [{
      equipmentType: "machine",
      label: "Cable machine",
      quantity: 1,
      weightKg: null,
      details: "Dual adjustable pulley",
    }],
  });
  const firstAfterDefaultChange = (await listGymProfilesForUser(firstUserId)).find((profile) => profile.id === first.id);
  assert.equal(firstAfterDefaultChange?.isDefault, false);
  assert.equal(office.isDefault, true);

  const edited = await updateGymProfileForUser(firstUserId, first.id, {
    name: "Garage Gym",
    equipmentItems: [{
      equipmentType: "dumbbell",
      label: "Adjustable dumbbells",
      quantity: 2,
      weightKg: 25,
      details: "Per dumbbell",
    }],
  });
  assert.equal(edited.name, "Garage Gym");
  assert.equal(edited.equipmentItems.length, 1);
  assert.equal(edited.equipmentItems[0].weightKg, 25);

  await assert.rejects(
    updateGymProfileForUser(secondUserId, first.id, { name: "Stolen profile" }),
    GymProfileNotFoundError,
    "Another account cannot update a profile by guessing its ID",
  );
  await assert.rejects(
    deleteGymProfileForUser(secondUserId, first.id),
    GymProfileNotFoundError,
    "Another account cannot delete a profile by guessing its ID",
  );

  await deleteGymProfileForUser(firstUserId, first.id);
  assert.equal((await listGymProfilesForUser(firstUserId)).some((profile) => profile.id === first.id), false);
  assert.equal((await listGymProfilesForUser(secondUserId))[0]?.id, sameNameForOtherUser.id);
  assert.equal((await listGymProfilesForUser(firstUserId)).find((profile) => profile.id === office.id)?.isDefault, true);
  console.log("Gym profile persistence, validation, defaults, and account isolation passed.");
}

runTests()
  .catch((error) => {
    console.error("Gym profile tests failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.delete(gymProfilesTable).where(inArray(gymProfilesTable.userId, [firstUserId, secondUserId]));
    await db.$client.end();
  });
