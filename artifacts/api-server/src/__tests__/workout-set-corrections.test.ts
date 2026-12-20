import assert from "node:assert/strict";
import {
  correctWorkoutSets,
  isWorkoutSetEditable,
  WORKOUT_SET_EDIT_WINDOW_MS,
} from "../lib/workout-set-corrections";
import type { WorkoutSet } from "../routes/types";

const now = new Date("2026-12-20T12:00:00.000Z");
const withinWindow = new Date(now.getTime() - WORKOUT_SET_EDIT_WINDOW_MS + 1);
const atBoundary = new Date(now.getTime() - WORKOUT_SET_EDIT_WINDOW_MS);
const beyondBoundary = new Date(atBoundary.getTime() - 1);
const createdInFuture = new Date(now.getTime() + 1);

assert.equal(isWorkoutSetEditable(withinWindow, now), true, "workouts created just inside 48 hours remain editable");
assert.equal(isWorkoutSetEditable(atBoundary, now), false, "workouts created exactly 48 hours ago are read-only");
assert.equal(isWorkoutSetEditable(beyondBoundary, now), false, "workouts older than 48 hours are read-only");
assert.equal(isWorkoutSetEditable(createdInFuture, now), false, "future timestamps are not editable");

const existingSets: WorkoutSet[] = [
  { exerciseId: 7, exerciseName: "Squat", setNumber: 1, reps: 8, weight: 60, rpe: 7, completed: true, modality: "strength" },
  { exerciseId: 8, exerciseName: "Bike", setNumber: 1, reps: null, weight: null, completed: true, modality: "cardio", durationSeconds: 300, distanceKm: 2 },
  { exerciseId: 7, exerciseName: "Squat", setNumber: 2, reps: 8, weight: 60, rpe: 8, completed: true, modality: "strength" },
];

const requestedWithAttemptedFieldChanges = [
  { exerciseId: 7, setNumber: 1, reps: 10, completed: true, weight: 999, rpe: 10 },
  { exerciseId: 7, setNumber: 2, reps: 8, completed: true },
  { exerciseId: 7, setNumber: 3, reps: 6, completed: true },
  { exerciseId: 8, setNumber: 1, reps: 0, completed: true, durationSeconds: 1, distanceKm: 99 },
];
const corrected = correctWorkoutSets(existingSets, requestedWithAttemptedFieldChanges);
assert.equal(corrected.error, null);
assert.equal(corrected.sets?.length, 4, "set counts can be increased");
assert.equal(corrected.sets?.[0].reps, 10, "reps can be corrected");
assert.equal(corrected.sets?.[0].weight, 60, "load cannot be changed through a set correction");
assert.equal(corrected.sets?.[0].rpe, 7, "effort cannot be changed through a set correction");
assert.equal(corrected.sets?.[1].exerciseId, 8, "existing cross-exercise order is preserved");
assert.equal(corrected.sets?.[1].durationSeconds, 300, "duration cannot be changed through a set correction");
assert.equal(corrected.sets?.[1].distanceKm, 2, "distance cannot be changed through a set correction");

const fewerSets = correctWorkoutSets(existingSets, [
  { exerciseId: 7, setNumber: 1, reps: 8, completed: true },
  { exerciseId: 8, setNumber: 1, completed: true },
]);
assert.equal(fewerSets.error, null);
assert.equal(fewerSets.sets?.length, 2, "set counts can be decreased without removing exercises");
assert.match(
  correctWorkoutSets(existingSets, [
    { exerciseId: 7, setNumber: 1, completed: true },
  ]).error ?? "",
  /Exercise selection cannot be changed/,
);
assert.match(
  correctWorkoutSets(existingSets, [{ exerciseId: 9, setNumber: 1, completed: true }]).error ?? "",
  /Exercise selection cannot be changed/,
);

console.log("Workout set edit boundaries and preservation passed.");
