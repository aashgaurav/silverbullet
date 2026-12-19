import assert from "node:assert/strict";
import {
  CreateExerciseBody,
  CreateWorkoutBody,
  ListWorkoutsResponse,
  UpdateExerciseBody,
  UpdateWorkoutBody,
} from "@workspace/api-zod";
import { validateWorkoutSetup } from "../lib/workout-setup";

const base = { date: "2026-12-19", sets: [] };
const exercise = { exerciseId: 7, exerciseName: "Air Squat" };

assert.equal(CreateWorkoutBody.safeParse(base).success, true, "legacy workout requests remain valid");
assert.equal(
  CreateWorkoutBody.safeParse({ ...base, sets: [{ exerciseId: 7, setNumber: 1, completed: true, modality: "amrap" }] }).success,
  true,
  "legacy set modality values remain valid",
);
assert.equal(CreateExerciseBody.safeParse({ name: "New Move", muscleGroup: "legs", category: "compound", modality: "emom" }).success, false);
assert.equal(UpdateExerciseBody.safeParse({ modality: "for-time" }).success, false);
assert.equal(UpdateWorkoutBody.safeParse({ setup: null }).success, true, "workout setups can be cleared");

const emom = { type: "emom" as const, intervalSeconds: 60, exercises: [exercise], results: [{ kind: "interval" as const, index: 1, exerciseId: 7, reps: 12, completed: true }] };
assert.equal(validateWorkoutSetup(emom), null);
assert.notEqual(validateWorkoutSetup({ ...emom, intervalSeconds: 30 }), null);
const multiExerciseEmom = {
  ...emom,
  exercises: [{ ...exercise, intervalCount: 5 }, { exerciseId: 8, exerciseName: "Push Up", intervalCount: 3 }],
  results: [
    { kind: "interval" as const, index: 5, exerciseId: 7, reps: 10, completed: true },
    { kind: "interval" as const, index: 3, exerciseId: 8, reps: 8, completed: true },
  ],
};
assert.equal(validateWorkoutSetup(multiExerciseEmom), null, "EMOM supports independent per-exercise interval counts");
assert.notEqual(validateWorkoutSetup({ ...multiExerciseEmom, results: [...multiExerciseEmom.results, { kind: "interval" as const, index: 4, exerciseId: 8 }] }), null);

const amrapReps = { type: "amrap" as const, amrapMode: "reps" as const, intervalSeconds: 45, exercises: [exercise], results: [{ kind: "round" as const, index: 1, exerciseId: 7, reps: 18, completed: true }] };
assert.equal(validateWorkoutSetup(amrapReps), null);
assert.notEqual(validateWorkoutSetup({ ...amrapReps, exercises: [] }), null);
const customAmrapReps = {
  ...amrapReps,
  exercises: [{ ...exercise, intervalCount: 3 }],
  results: [{ kind: "round" as const, index: 3, exerciseId: 7, reps: 20, completed: true }],
};
assert.equal(validateWorkoutSetup(customAmrapReps), null, "AMRAP Reps supports the current edited interval count");
assert.notEqual(validateWorkoutSetup({ ...customAmrapReps, results: [{ ...customAmrapReps.results[0], index: 4 }] }), null);
assert.equal(CreateWorkoutBody.safeParse({ ...base, setup: { ...customAmrapReps, exercises: [{ ...exercise, intervalCount: 101 }] } }).success, false);

const amrapRounds = {
  type: "amrap" as const,
  amrapMode: "rounds" as const,
  timeCapSeconds: 600,
  restBetweenRounds: true,
  exercises: [{ ...exercise, repsTarget: 15 }, { exerciseId: 8, exerciseName: "Push Up", repsTarget: 10 }],
  results: [{ kind: "round" as const, index: 1, exerciseId: 7, reps: 15, completed: true }],
};
assert.equal(CreateWorkoutBody.safeParse({ ...base, setup: amrapRounds }).success, true, "round setup configuration can be submitted");
assert.equal(validateWorkoutSetup(amrapRounds), null);
assert.notEqual(validateWorkoutSetup({ ...amrapRounds, exercises: [{ ...exercise }] }), null);

const ladders = {
  type: "ladders" as const,
  ladderDirection: "ascending" as const,
  ladderStartReps: 2,
  ladderIncrement: 2,
  ladderStopAt: 10,
  exercises: [exercise],
  results: [{ kind: "rung" as const, index: 1, exerciseId: 7, reps: 2, completed: true }],
};
assert.equal(validateWorkoutSetup(ladders), null);
assert.equal(validateWorkoutSetup({ ...ladders, ladderDirection: undefined }), null, "legacy ladders without direction remain valid");
assert.notEqual(validateWorkoutSetup({ ...ladders, ladderStopAt: 1 }), null, "ascending ladder rejects stop below start");
const descendingLadder = {
  type: "ladders" as const,
  ladderDirection: "descending" as const,
  ladderStartReps: 10,
  ladderIncrement: 2,
  ladderStopAt: 1,
  exercises: [exercise],
  results: [{ kind: "rung" as const, index: 1, exerciseId: 7, reps: 10, completed: true }],
};
assert.equal(validateWorkoutSetup(descendingLadder), null, "descending ladder supports 10 down to 1 by 2");
assert.notEqual(validateWorkoutSetup({ ...descendingLadder, ladderStartReps: 1, ladderStopAt: 10 }), null, "descending ladder rejects start below stop");
const bothLadder = {
  type: "ladders" as const,
  ladderDirection: "both" as const,
  ladderStartReps: 2,
  ladderIncrement: 2,
  ladderStopAt: 10,
  exercises: [exercise],
  results: [{ kind: "rung" as const, index: 1, exerciseId: 7, reps: 2, completed: true }],
};
assert.equal(validateWorkoutSetup(bothLadder), null, "both (ascending then descending) ladder is valid");
assert.notEqual(validateWorkoutSetup({ ...bothLadder, ladderStartReps: 10, ladderStopAt: 2 }), null, "both ladder rejects peak below start");

const forTime = {
  type: "for-time" as const,
  timeCapSeconds: 900,
  exercises: [{ ...exercise, repsTarget: 20 }],
  results: [
    { kind: "attempt" as const, index: 1, elapsedSeconds: 412, completed: true },
    { kind: "attempt" as const, index: 1, exerciseId: 7, reps: 20, completed: true },
  ],
};
assert.equal(UpdateWorkoutBody.safeParse({ setup: forTime }).success, true, "For Time results can be updated");
assert.equal(validateWorkoutSetup(forTime), null);
assert.notEqual(validateWorkoutSetup({ ...forTime, exercises: [] }), null);

const legacyHistory = ListWorkoutsResponse.parse([{
  id: 1, routineId: null, routineName: null, gymProfileId: null, gymProfileName: null,
  date: "2026-12-19", durationMinutes: null, notes: null, sets: [], totalVolume: 0, createdAt: "2026-12-19T00:00:00.000Z",
}]);
assert.equal(legacyHistory[0].setup, undefined, "legacy history can omit setup");
const setupHistory = ListWorkoutsResponse.parse([{
  ...legacyHistory[0], setup: emom,
}]);
assert.equal(setupHistory[0].setup?.results?.[0].reps, 12, "setup scores survive response validation");

console.log("Workout setup validation and legacy compatibility passed.");
