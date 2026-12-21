import assert from "node:assert/strict";
import {
  CreateExerciseBody,
  CreateBodyMetricBody,
  CreateWorkoutBody,
  GetWorkoutResponse,
  ListExercisesQueryParams,
  UpdateBodyMetricBody,
  ListWorkoutsResponse,
  UpdateExerciseBody,
  UpdateWorkoutBody,
} from "@workspace/api-zod";
import { assembleWorkoutSetupSegments } from "@workspace/api-zod";
import { validateWorkoutSetup } from "../lib/workout-setup";
import { normalizeExerciseModality } from "../routes/types";

const base = { date: "2026-12-19", sets: [] };
const exercise = { exerciseId: 7, exerciseName: "Air Squat" };

assert.equal(CreateWorkoutBody.safeParse(base).success, true, "legacy workout requests remain valid");
for (const modality of ["amrap", "emom", "ladders", "for-time"]) {
  assert.equal(CreateExerciseBody.safeParse({ name: "New Move", muscleGroup: "legs", category: "compound", modality }).success, false, `${modality} is a workout setup format, not an exercise modality`);
  assert.equal(UpdateExerciseBody.safeParse({ modality }).success, false, `${modality} cannot update an exercise modality`);
  assert.equal(ListExercisesQueryParams.safeParse({ modality }).success, false, `${modality} cannot be used as an exercise modality filter`);
  assert.equal(CreateWorkoutBody.safeParse({ ...base, sets: [{ exerciseId: 7, setNumber: 1, completed: true, modality }] }).success, false, `${modality} cannot be stored as a set modality`);
}
assert.equal(UpdateWorkoutBody.safeParse({ setup: null }).success, true, "workout setups can be cleared");
for (const legacyModality of ["amrap", "emom", "ladders", "for-time"]) {
  assert.equal(normalizeExerciseModality(legacyModality), "timed", "stored legacy exercise modalities no longer escape API boundaries");
}
assert.throws(() => normalizeExerciseModality("unexpected"), /Unsupported stored exercise modality/);
const createdMetric = CreateBodyMetricBody.parse({ date: "2026-12-19", leftArm: 31, rightArm: 32 });
assert.equal("leftArm" in createdMetric, false, "body metric input no longer includes legacy arm fields");
assert.equal("rightArm" in createdMetric, false, "body metric input no longer includes legacy arm fields");
const updatedMetric = UpdateBodyMetricBody.parse({ leftArm: 31, rightArm: 32 });
assert.equal("leftArm" in updatedMetric, false, "body metric updates no longer include legacy arm fields");
assert.equal("rightArm" in updatedMetric, false, "body metric updates no longer include legacy arm fields");
assert.equal(CreateWorkoutBody.safeParse({ ...base, setup: { type: "emom", intervalSeconds: 60, exercises: [exercise] } }).success, true, "EMOM remains a workout setup format");
assert.equal(CreateWorkoutBody.safeParse({ ...base, setup: { type: "amrap", amrapMode: "reps", intervalSeconds: 60, exercises: [exercise] } }).success, true, "AMRAP remains a workout setup format");
assert.equal(CreateWorkoutBody.safeParse({ ...base, setup: { type: "ladders", ladderStartReps: 1, ladderIncrement: 1, ladderStopAt: 5, exercises: [exercise] } }).success, true, "Ladders remain a workout setup format");
assert.equal(CreateWorkoutBody.safeParse({ ...base, setup: { type: "for-time", exercises: [exercise] } }).success, true, "For Time remains a workout setup format");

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

const strengthSegment = { id: "segment-1", setup: { type: "strength" as const } };
const emomSegment = { id: "segment-2", setup: emom };
const mixedWorkout = {
  ...base,
  setup: emomSegment.setup,
  setupSegments: [strengthSegment, emomSegment],
  sets: [
    { exerciseId: 7, exerciseName: "Air Squat", setNumber: 1, reps: 10, weight: 40, completed: true, modality: "strength" as const, setupSegmentId: "segment-1" },
    { exerciseId: 7, exerciseName: "Air Squat", setNumber: 2, reps: 12, completed: true, modality: "strength" as const, setupSegmentId: "segment-2" },
  ],
};
const compiledStrengthToEmom = assembleWorkoutSetupSegments([
  { ...strengthSegment, sets: [{ exerciseId: 7, setNumber: 1, reps: 10, weight: 50, completed: true, modality: "strength" as const, setupSegmentId: strengthSegment.id }] },
  { ...emomSegment, sets: [{ exerciseId: 7, setNumber: 1, reps: 12, completed: true, modality: "strength" as const, setupSegmentId: emomSegment.id }] },
]);
assert.deepEqual(compiledStrengthToEmom.sets.map((set) => [set.setupSegmentId, set.setNumber, set.weight, set.reps]), [
  ["segment-1", 1, 50, 10],
  ["segment-2", 2, undefined, 12],
], "switching Strength to EMOM preserves original set values and assigns both segments");
const amrapSingleExerciseSegment = {
  id: "segment-3",
  setup: { ...amrapReps, exercises: [{ ...exercise, intervalCount: 5 }] },
  sets: [{ exerciseId: 7, setNumber: 1, reps: 18, completed: true, modality: "strength" as const, setupSegmentId: "segment-3" }],
};
const formatToFormat = assembleWorkoutSetupSegments([
  ...compiledStrengthToEmom.setupSegments.map((segment, index) => ({
    ...segment,
    sets: [compiledStrengthToEmom.sets[index]],
  })),
  amrapSingleExerciseSegment,
]);
assert.deepEqual(formatToFormat.setupSegments.map((segment) => segment.id), ["segment-1", "segment-2", "segment-3"]);
assert.equal(formatToFormat.setupSegments[2].setup.exercises?.length, 1, "AMRAP Reps is isolated to its new one-exercise segment");
assert.equal(formatToFormat.sets.length, 3, "format switching retains all earlier completed sets");
assert.equal(formatToFormat.sets[2].setNumber, 3, "new segment entries continue set numbering for repeated exercises");
const durationEntry = { exerciseId: 7, setNumber: 1, reps: 8, durationSeconds: 90, distanceKm: 1.25, completed: true, modality: "cardio" as const, setupSegmentId: "cardio-segment" };
const durationRoundTrip = assembleWorkoutSetupSegments([{ id: "cardio-segment", setup: emom, sets: [durationEntry] }]);
assert.equal(durationRoundTrip.sets[0].modality, "cardio");
assert.equal(durationRoundTrip.sets[0].durationSeconds, 90);
assert.equal(durationRoundTrip.sets[0].distanceKm, 1.25, "segment serialization keeps timed and distance values");
assert.equal(CreateWorkoutBody.safeParse(mixedWorkout).success, true, "mixed segment requests accept setup-bound set entries");
assert.equal(validateWorkoutSetup(strengthSegment.setup), null, "strength segments remain valid");
const singleSetup = assembleWorkoutSetupSegments([{ ...emomSegment, sets: mixedWorkout.sets.slice(1) }], emomSegment.setup);
assert.equal(singleSetup.setup?.type, "emom");
assert.deepEqual(singleSetup.setupSegments.map((segment) => segment.id), ["segment-2"], "single-setup clients retain the legacy setup summary");

const legacyHistory = ListWorkoutsResponse.parse([{
  id: 1, routineId: null, routineName: null, gymProfileId: null, gymProfileName: null,
  date: "2026-12-19", durationMinutes: null, notes: null, sets: [], totalVolume: 0, createdAt: "2026-12-19T00:00:00.000Z",
}]);
assert.equal(legacyHistory[0].setup, undefined, "legacy history can omit setup");
const setupHistory = ListWorkoutsResponse.parse([{
  ...legacyHistory[0], setup: emom,
}]);
assert.equal(setupHistory[0].setup?.results?.[0].reps, 12, "setup scores survive response validation");
const mixedHistory = ListWorkoutsResponse.parse([{
  ...legacyHistory[0],
  setup: emomSegment.setup,
  setupSegments: [strengthSegment, emomSegment],
  sets: mixedWorkout.sets,
}]);
assert.deepEqual(mixedHistory[0].setupSegments?.map((segment) => segment.id), ["segment-1", "segment-2"]);
assert.deepEqual(mixedHistory[0].sets.map((set) => set.setupSegmentId), ["segment-1", "segment-2"]);
assert.equal(mixedHistory[0].setupSegments?.[1].setup.results?.[0].reps, 12, "segment results survive response validation");
const createdWorkoutResponse = GetWorkoutResponse.parse({
  id: 22, routineId: null, routineName: null, gymProfileId: null, gymProfileName: null,
  ...mixedWorkout, totalVolume: 200, createdAt: "2026-12-19T00:00:00.000Z",
});
assert.deepEqual(createdWorkoutResponse.setupSegments?.map((segment) => segment.id), ["segment-1", "segment-2"]);
assert.equal(createdWorkoutResponse.sets[1].setupSegmentId, "segment-2", "create/read response keeps setup-to-set association");

console.log("Exercise modality and workout setup validation passed.");
