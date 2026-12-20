import assert from "node:assert/strict";
import { GetWorkoutResponse } from "@workspace/api-zod";
import { calculateWorkoutCompletion } from "../lib/workout-completion";
import type { WorkoutSet } from "../routes/types";

const strengthSet = (exerciseId: number, weight: number, reps: number, setNumber = 1): WorkoutSet => ({
  exerciseId,
  exerciseName: `Exercise ${exerciseId}`,
  setNumber,
  weight,
  reps,
  completed: true,
  modality: "strength",
});

const firstPerformance = calculateWorkoutCompletion("2026-12-20", [], [
  strengthSet(4, 50, 10, 1),
  strengthSet(4, 60, 5, 2),
]);
assert.equal(firstPerformance.personalRecords.length, 1, "first weighted performance establishes a record");
assert.deepEqual(firstPerformance.personalRecords[0].records, ["top_set_weight", "exercise_volume"]);
assert.deepEqual(firstPerformance.sets[0].prTypes, ["exercise_volume"]);
assert.deepEqual(firstPerformance.sets[1].prTypes, ["top_set_weight"]);
assert.equal(firstPerformance.bests[0].maxSetWeight, 60);
assert.equal(firstPerformance.bests[0].maxWorkoutVolume, 800);

const previous = [{
  date: "2026-12-19",
  sets: [strengthSet(4, 60, 5), strengthSet(4, 50, 10, 2)],
}];
const weightImprovement = calculateWorkoutCompletion("2026-12-20", previous, [
  strengthSet(4, 65, 5),
  strengthSet(4, 40, 10, 2),
]);
assert.deepEqual(weightImprovement.personalRecords[0].records, ["top_set_weight"]);
assert.deepEqual(weightImprovement.sets[0].prTypes, ["top_set_weight"]);

const volumeImprovement = calculateWorkoutCompletion("2026-12-20", previous, [
  strengthSet(4, 60, 10),
  strengthSet(4, 55, 10, 2),
]);
assert.deepEqual(volumeImprovement.personalRecords[0].records, ["exercise_volume"]);
assert.deepEqual(volumeImprovement.sets[0].prTypes, ["exercise_volume"], "volume PR highlights the session's best-effort set");

const weeklyAndLifetime = calculateWorkoutCompletion("2026-12-20", [
  ...Array.from({ length: 7 }, (_, index) => ({ date: `2026-11-${String(20 + index).padStart(2, "0")}`, sets: [] })),
  { date: "2026-12-15", sets: [] },
  { date: "2026-12-18", sets: [] },
], []);
assert.equal(weeklyAndLifetime.celebration.type, "weekly", "weekly milestone takes precedence over a simultaneous lifetime milestone");

const returning = calculateWorkoutCompletion("2026-12-20", [
  { date: "2026-11-22", sets: [] },
  ...Array.from({ length: 9 }, (_, index) => ({ date: `2026-10-${String(index + 1).padStart(2, "0")}`, sets: [] })),
], []);
assert.equal(returning.celebration.type, "return", "return message takes precedence over lifetime milestone");

const lifetime = calculateWorkoutCompletion("2026-12-20", Array.from({ length: 9 }, (_, index) => ({
  date: `2026-12-${String(index + 1).padStart(2, "0")}`,
  sets: [],
})), []);
assert.equal(lifetime.celebration.type, "lifetime");

const exactBreak = calculateWorkoutCompletion("2026-12-20", [{ date: "2026-11-22", sets: [] }], []);
assert.equal(exactBreak.celebration.type, "return", "28 days away qualifies for the return message");

const volumeEquivalent = calculateWorkoutCompletion("2026-12-20", [], [
  strengthSet(4, 65, 30),
]);
assert.equal(volumeEquivalent.celebration.type, "volume");
assert.deepEqual(volumeEquivalent.celebration.volumeEquivalent, {
  reference: "elephant",
  count: 2.5,
  weightKg: 780,
});
assert.match(volumeEquivalent.celebration.message, /2\.5 elephants/);
for (const [weight, expectedReference] of [
  [60, "full beer keg"],
  [180, "gorilla"],
  [30_000, "whale"],
  [36_000, "semi-truck"],
] as const) {
  const equivalent = calculateWorkoutCompletion("2026-12-20", [], [strengthSet(4, weight, 1)]);
  assert.equal(equivalent.celebration.volumeEquivalent?.reference, expectedReference);
}

const nonWeighted = calculateWorkoutCompletion("2026-12-20", [], [
  {
    exerciseId: 9,
    exerciseName: "Run",
    setNumber: 1,
    weight: 20,
    reps: 10,
    completed: true,
    modality: "cardio",
    durationSeconds: 900,
    distanceKm: 2,
  },
  {
    exerciseId: 10,
    exerciseName: "Plank",
    setNumber: 1,
    weight: 20,
    reps: 10,
    completed: true,
    modality: "timed",
    durationSeconds: 90,
  },
]);
assert.equal(nonWeighted.celebration.type, "general");
assert.equal(nonWeighted.personalRecords.length, 0);
assert.equal(nonWeighted.bests.length, 0, "cardio never creates a weighted record row");
assert.equal(nonWeighted.celebration.message.includes("kg"), false);

const apiResult = GetWorkoutResponse.parse({
  id: 91,
  routineId: null,
  routineName: null,
  gymProfileId: null,
  gymProfileName: null,
  date: "2026-12-20",
  durationMinutes: 45,
  notes: null,
  sets: firstPerformance.sets,
  totalVolume: 800,
  celebration: firstPerformance.celebration,
  personalRecords: firstPerformance.personalRecords,
  createdAt: "2026-12-20T12:00:00.000Z",
});
assert.equal(apiResult.personalRecords?.[0].records.includes("top_set_weight"), true);
assert.equal(apiResult.sets[1].prTypes?.includes("top_set_weight"), true);

console.log("Workout completion, milestones, and personal record calculations passed.");
