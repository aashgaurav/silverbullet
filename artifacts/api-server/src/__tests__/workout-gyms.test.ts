import assert from "node:assert/strict";
import { eq, inArray } from "drizzle-orm";
import { db, gymProfilesTable, workoutsTable } from "@workspace/db";
import { CreateWorkoutBody, ListWorkoutsResponse } from "@workspace/api-zod";
import { getOwnedWorkoutGym } from "../lib/workout-gym";

const userA = `workout_gym_test_a_${Date.now()}`;
const userB = `workout_gym_test_b_${Date.now()}`;
const createdWorkoutIds: number[] = [];
const createdGymIds: number[] = [];

async function runTests() {
  try {
    assert.equal(CreateWorkoutBody.safeParse({ date: "2026-12-19", sets: [] }).success, true, "Gym selection is optional");
    assert.equal(CreateWorkoutBody.safeParse({ date: "2026-12-19", gymProfileId: 12, sets: [] }).success, true);

    const [gymA] = await db.insert(gymProfilesTable).values({
      userId: userA,
      name: "Downtown Gym",
    }).returning();
    createdGymIds.push(gymA.id);

    const [gymB] = await db.insert(gymProfilesTable).values({
      userId: userB,
      name: "Other User Gym",
    }).returning();
    createdGymIds.push(gymB.id);

    assert.deepEqual(await getOwnedWorkoutGym(userA, gymA.id), {
      id: gymA.id,
      name: "Downtown Gym",
    });
    assert.equal(await getOwnedWorkoutGym(userA, gymB.id), null, "A user cannot select another account's gym");

    const [withoutGym] = await db.insert(workoutsTable).values({
      userId: userA,
      date: "2026-12-19",
      sets: [],
    }).returning();
    createdWorkoutIds.push(withoutGym.id);
    assert.equal(withoutGym.gymProfileId, null, "A workout may be saved without a gym");
    assert.equal(withoutGym.gymProfileName, null);

    const [withGym] = await db.insert(workoutsTable).values({
      userId: userA,
      gymProfileId: gymA.id,
      gymProfileName: gymA.name,
      date: "2026-12-19",
      sets: [],
    }).returning();
    createdWorkoutIds.push(withGym.id);
    assert.equal(withGym.gymProfileId, gymA.id);
    assert.equal(withGym.gymProfileName, "Downtown Gym");

    const response = ListWorkoutsResponse.parse([
      {
        id: withoutGym.id,
        routineId: null,
        routineName: null,
        gymProfileId: withoutGym.gymProfileId,
        gymProfileName: withoutGym.gymProfileName,
        date: withoutGym.date,
        durationMinutes: null,
        notes: null,
        sets: [],
        totalVolume: withoutGym.totalVolume,
        createdAt: withoutGym.createdAt.toISOString(),
      },
      {
        id: withGym.id,
        routineId: null,
        routineName: null,
        gymProfileId: withGym.gymProfileId,
        gymProfileName: withGym.gymProfileName,
        date: withGym.date,
        durationMinutes: null,
        notes: null,
        sets: [],
        totalVolume: withGym.totalVolume,
        createdAt: withGym.createdAt.toISOString(),
      },
    ]);
    assert.equal(response[0].gymProfileName, null);
    assert.equal(response[1].gymProfileName, "Downtown Gym");

    await db.delete(gymProfilesTable).where(eq(gymProfilesTable.id, gymA.id));
    const [afterGymDeletion] = await db.select().from(workoutsTable).where(eq(workoutsTable.id, withGym.id));
    assert.equal(afterGymDeletion.gymProfileId, null, "Deleting a gym detaches the optional foreign key");
    assert.equal(afterGymDeletion.gymProfileName, "Downtown Gym", "The history name snapshot survives gym deletion");
    const deletedGymHistory = ListWorkoutsResponse.parse([{
      id: afterGymDeletion.id,
      routineId: null,
      routineName: null,
      gymProfileId: afterGymDeletion.gymProfileId,
      gymProfileName: afterGymDeletion.gymProfileName,
      date: afterGymDeletion.date,
      durationMinutes: null,
      notes: null,
      sets: [],
      totalVolume: afterGymDeletion.totalVolume,
      createdAt: afterGymDeletion.createdAt.toISOString(),
    }]);
    assert.equal(deletedGymHistory[0].gymProfileId, null);
    assert.equal(deletedGymHistory[0].gymProfileName, "Downtown Gym");

    console.log("Workout gym ownership, optional profiles, response shape, and deletion history passed.");
  } finally {
    if (createdWorkoutIds.length) {
      await db.delete(workoutsTable).where(inArray(workoutsTable.id, createdWorkoutIds));
    }
    if (createdGymIds.length) {
      await db.delete(gymProfilesTable).where(inArray(gymProfilesTable.id, createdGymIds));
    }
    await db.$client.end();
  }
}

runTests().catch((error) => {
  console.error("Workout gym tests failed:", error);
  process.exitCode = 1;
});
