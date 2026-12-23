import assert from "node:assert/strict";
import test from "node:test";
import {
  buildQuickWorkout,
  canonicalMuscleGroup,
  deriveMuscleRecovery,
  mapExerciseMuscles,
  MUSCLE_GROUPS,
  parseQuickWorkoutDraft,
  quickWorkoutDraftPath,
  QUICK_WORKOUT_ALL_MUSCLES,
  QUICK_WORKOUT_SHOW_MUSCLES,
} from "./quick-workout-planner.ts";

const makeExercise = (id, name, options = {}) => ({
  id,
  name,
  muscleGroup: options.muscleGroup ?? options.targetMuscleGroup ?? "chest",
  targetMuscleGroup: options.targetMuscleGroup ?? options.muscleGroup ?? "chest",
  secondaryMuscles: options.secondaryMuscles ?? [],
  category: options.category ?? "compound",
  modality: options.modality ?? "strength",
  primaryExerciseClassification: options.primaryExerciseClassification ?? null,
  difficultyLevel: null,
  equipment: options.equipment ?? "bodyweight",
  primaryEquipment: options.primaryEquipment ?? "bodyweight",
  notes: null,
  videoUrl: null,
  isCustom: false,
});

const at = (hoursAgo) => new Date(Date.now() - hoursAgo * 3_600_000).toISOString();
const workout = (createdAt, exerciseIds) => ({
  date: createdAt.slice(0, 10),
  createdAt,
  sets: exerciseIds.map((exerciseId) => ({ exerciseId })),
});
const allEquipment = ["bodyweight", "barbell", "dumbbell", "cardio"];

test("maps canonical and secondary muscles into front and back anatomy groups", () => {
  assert.equal(canonicalMuscleGroup("Pectoralis Major"), "chest");
  assert.equal(canonicalMuscleGroup("lower-back"), "lowerBack");
  assert.equal(canonicalMuscleGroup("legs"), null, "ambiguous umbrella values remain unmapped");
  const mapped = mapExerciseMuscles(makeExercise(1, "Press", {
    targetMuscleGroup: "Chest",
    secondaryMuscles: ["Triceps", "Shoulders"],
  }));
  assert.deepEqual(new Set(mapped.groups), new Set(["chest", "triceps", "shoulders"]));
  assert.equal(mapped.hasUnmappedMetadata, false);
  const placement = new Map(MUSCLE_GROUPS.map((item) => [item.id, item.view]));
  assert.equal(placement.get("chest"), "anterior");
  assert.equal(placement.get("quads"), "anterior");
  assert.equal(placement.get("triceps"), "posterior");
  assert.equal(placement.get("glutes"), "posterior");
});

test("uses each group's latest history exposure and the 48/24 hour estimates", () => {
  const compound = makeExercise(1, "Bench Press", { targetMuscleGroup: "Chest", category: "compound" });
  const isolation = makeExercise(2, "Biceps Curl", { targetMuscleGroup: "Biceps", category: "isolation" });
  const now = Date.now();
  const timestampAt = (hoursAgo, offsetMs = 0) => new Date(now - hoursAgo * 3_600_000 + offsetMs).toISOString();
  const recentIsolation = workout(timestampAt(30), [2]);
  const latest = workout(timestampAt(30, 1000), [1]);
  const recovery = deriveMuscleRecovery([
    workout(timestampAt(80), [1]),
    recentIsolation,
    latest,
  ], [compound, isolation], now);

  const byId = new Map(recovery.groups.map((item) => [item.group, item]));
  assert.equal(byId.get("chest").state, "partial");
  assert.equal(byId.get("chest").lastExposure.recoveryHours, 48);
  assert.equal(byId.get("biceps").state, "rested");
  assert.equal(byId.get("biceps").lastExposure.recoveryHours, 24);
  assert.equal(byId.get("glutes").state, "no_history");
  assert.equal(recovery.latestWorkout.sets[0].exerciseId, 1);
  const afterRecoveryWindow = deriveMuscleRecovery([latest], [compound, isolation], now + 24 * 3_600_000);
  assert.equal(afterRecoveryWindow.groups.find((item) => item.group === "chest").state, "rested");
  const isolationPartial = deriveMuscleRecovery([workout(timestampAt(18), [2])], [isolation], now);
  assert.equal(isolationPartial.groups.find((item) => item.group === "biceps").state, "partial");
});

test("marks unknown history rather than claiming unmapped groups are rested", () => {
  const known = makeExercise(1, "Press", { targetMuscleGroup: "Chest" });
  const ambiguous = makeExercise(2, "Unknown exercise", { targetMuscleGroup: "Legs", muscleGroup: "Lower body" });
  const recovery = deriveMuscleRecovery([workout(at(6), [1, 2, 99])], [known, ambiguous]);
  const byId = new Map(recovery.groups.map((item) => [item.group, item]));

  assert.equal(recovery.unmappedExerciseCount, 2);
  assert.equal(byId.get("chest").state, "recent");
  assert.equal(byId.get("quads").state, "unknown");
  assert.equal(byId.get("glutes").state, "unknown");
});

test("flags mapped muscles with unknown exercise classification", () => {
  const unknownType = makeExercise(3, "Lat movement", { targetMuscleGroup: "Lats", category: "not classified" });
  const recovery = deriveMuscleRecovery([workout(at(6), [3])], [unknownType]);
  const lats = recovery.groups.find((item) => item.group === "lats");
  assert.equal(recovery.unmappedExerciseCount, 1);
  assert.equal(lats.lastExposure.recoveryHours, 48, "unknown exercise type uses the longer planning window");
  assert.equal(lats.state, "recent");
});

test("builds goal-specific, equipment-compatible plans within the selected time", () => {
  const exercises = [
    makeExercise(1, "Bench Press", { targetMuscleGroup: "Chest", category: "compound", primaryEquipment: "barbell", equipment: "barbell" }),
    makeExercise(2, "Squat", { targetMuscleGroup: "Quads", category: "compound", primaryEquipment: "barbell", equipment: "barbell" }),
    makeExercise(3, "Cable Curl", { targetMuscleGroup: "Biceps", category: "isolation", primaryEquipment: "cable", equipment: "cable" }),
    makeExercise(4, "Triceps Extension", { targetMuscleGroup: "Triceps", category: "isolation", primaryEquipment: "dumbbell", equipment: "dumbbell" }),
    makeExercise(5, "Lateral Raise", { targetMuscleGroup: "Shoulders", category: "isolation", primaryEquipment: "dumbbell", equipment: "dumbbell" }),
    makeExercise(6, "Bike", { targetMuscleGroup: "Unknown", muscleGroup: "Unknown", modality: "cardio", primaryEquipment: "cardio", equipment: "cardio" }),
    makeExercise(7, "Burpees", { targetMuscleGroup: "Chest", modality: "hiit" }),
  ];
  const recovery = deriveMuscleRecovery([], exercises).groups;
  const build = (goal, equipment = allEquipment, durationMinutes = 30) => buildQuickWorkout({
    goal, durationMinutes, equipment, exercises, recovery, random: () => 0.5,
  });

  const strength = build("strength");
  assert.equal(strength.reason, null);
  assert.ok(strength.plan.exercises.every(({ exerciseId }) => [1, 2].includes(exerciseId)));

  const bodyPump = build("body_pump");
  const selected = bodyPump.plan.exercises.map(({ exerciseId }) => exercises.find((item) => item.id === exerciseId));
  const isolations = selected.filter((item) => item.category === "isolation");
  assert.ok(isolations.length >= Math.ceil(selected.length / 2));
  assert.ok(isolations.some((item) => QUICK_WORKOUT_SHOW_MUSCLES.includes(
    item.targetMuscleGroup.toLowerCase(),
  )));
  assert.ok(selected.some((item) => item.category === "compound"), "body pump includes compounds when available");

  const energy = build("energy", ["bodyweight", "barbell"]);
  assert.ok(energy.plan.exercises.some((item) => item.durationSeconds > 0));
  assert.ok(energy.plan.exercises.some((item) => item.reps));
  assert.ok(energy.plan.exercises.reduce((sum, item) => sum + (item.durationSeconds ?? 0), 0) <= 30 * 60);
  const incompleteEnergy = build("energy", ["bodyweight"]);
  assert.equal(incompleteEnergy.reason, "insufficient_goal_mix");

  const cardio = build("cardio");
  assert.ok(cardio.plan.exercises.every((item) => item.durationSeconds && !item.reps));
  const fullBody = build("full_body");
  assert.ok(fullBody.plan.exercises.length > 0);
  assert.ok(new Set(fullBody.plan.exercises.flatMap((item) =>
    exercises.find((exerciseItem) => exerciseItem.id === item.exerciseId).targetMuscleGroup,
  )).size > 1);

  const bodyweightOnly = build("strength", ["bodyweight"]);
  assert.equal(bodyweightOnly.reason, "no_compatible_exercises");
  assert.equal(build("full_body", allEquipment, 9).reason, "duration");
  for (const plan of [strength.plan, bodyPump.plan, energy.plan, cardio.plan, fullBody.plan]) {
    assert.equal(plan.durationMinutes, 30);
    assert.ok(plan.exercises.length > 0);
    assert.ok(plan.estimatedMinutes <= plan.durationMinutes);
  }
});

test("balances default plans across all show muscles and supports a single-muscle focus", () => {
  const exercises = [
    makeExercise(1, "Bench press", { targetMuscleGroup: "Chest", category: "compound" }),
    makeExercise(2, "Triceps extension", { targetMuscleGroup: "Triceps", category: "isolation" }),
    makeExercise(3, "Biceps curl", { targetMuscleGroup: "Biceps", category: "isolation" }),
    makeExercise(4, "Lateral raise", { targetMuscleGroup: "Shoulders", category: "isolation" }),
    makeExercise(5, "Squat", { targetMuscleGroup: "Quads", category: "compound" }),
    makeExercise(6, "Crunch", { targetMuscleGroup: "Abs", category: "isolation" }),
    makeExercise(7, "Chest fly", { targetMuscleGroup: "Chest", category: "isolation" }),
  ];
  const recovery = deriveMuscleRecovery([], exercises).groups;
  const balanced = buildQuickWorkout({
    goal: "full_body",
    durationMinutes: 30,
    equipment: allEquipment,
    exercises,
    recovery,
    random: () => 0.5,
  });
  const selectedExercises = balanced.plan.exercises.map((item) => exercises.find((exercise) => exercise.id === item.exerciseId));
  const covered = new Set(selectedExercises.flatMap((exercise) => mapExerciseMuscles(exercise).groups));
  assert.equal(balanced.reason, null);
  assert.ok(QUICK_WORKOUT_SHOW_MUSCLES.every((group) => covered.has(group)));
  assert.ok(balanced.plan.exercises.every((item) => item.sets === 2), "balanced plans use a compact prescription to fit broad coverage");

  const focused = buildQuickWorkout({
    goal: "body_pump",
    durationMinutes: 30,
    equipment: allEquipment,
    exercises,
    recovery,
    muscleFocus: "shoulders",
    random: () => 0.5,
  });
  assert.equal(focused.reason, null);
  assert.ok(focused.plan.exercises.length > 0);
  assert.ok(focused.plan.exercises.every((item) =>
    mapExerciseMuscles(exercises.find((exercise) => exercise.id === item.exerciseId)).groups.includes("shoulders"),
  ));
  assert.equal(focused.plan.exercises[0].sets, 2, "focused body-pump sessions use the higher-repetition prescription");

  const unavailable = buildQuickWorkout({
    goal: "body_pump",
    durationMinutes: 30,
    equipment: allEquipment,
    exercises,
    recovery,
    muscleFocus: "lats",
    random: () => 0.5,
  });
  assert.equal(unavailable.reason, "no_compatible_exercises");
  assert.match(unavailable.note, /No compatible lats exercises/);
});

test("strength supports selected muscle groups while full-body styles stay automatic", () => {
  const exercises = [
    makeExercise(1, "Bench press", { targetMuscleGroup: "Chest", category: "compound" }),
    makeExercise(2, "Squat", { targetMuscleGroup: "Quads", category: "compound" }),
    makeExercise(3, "Row", { targetMuscleGroup: "Lats", category: "compound" }),
    makeExercise(4, "Curl", { targetMuscleGroup: "Biceps", category: "compound" }),
    makeExercise(5, "Burpees", { targetMuscleGroup: "Unknown", muscleGroup: "Unknown", modality: "hiit" }),
  ];
  const recovery = deriveMuscleRecovery([], exercises).groups;
  const build = (goal, muscleTargets) => buildQuickWorkout({
    goal,
    durationMinutes: 30,
    equipment: allEquipment,
    exercises,
    recovery,
    muscleTargets,
    random: () => 0.5,
  });

  assert.equal(QUICK_WORKOUT_ALL_MUSCLES.length, MUSCLE_GROUPS.length);
  const selectedStrength = build("strength", ["chest", "quads"]);
  assert.deepEqual(
    new Set(selectedStrength.plan.exercises.map((item) =>
      mapExerciseMuscles(exercises.find((exercise) => exercise.id === item.exerciseId)).groups[0],
    )),
    new Set(["chest", "quads"]),
  );
  const singleGroupStrength = buildQuickWorkout({
    goal: "strength",
    durationMinutes: 30,
    equipment: allEquipment,
    exercises,
    recovery,
    muscleTargets: ["chest"],
    muscleFocus: "chest",
    random: () => 0.5,
  });
  assert.equal(singleGroupStrength.plan.exercises[0].sets, 3);

  const fullBody = build("full_body", ["chest"]);
  assert.ok(fullBody.plan.exercises.some((item) => item.exerciseId === 2 || item.exerciseId === 3));
  const energy = build("energy", ["chest"]);
  assert.ok(energy.plan.exercises.some((item) => item.exerciseId === 2 || item.exerciseId === 3));
});

test("commercial cardio plans favor cardio machines while home plans avoid them", () => {
  const exercises = [
    makeExercise(1, "Jump Rope", { targetMuscleGroup: "Unknown", muscleGroup: "Unknown", modality: "cardio", equipment: "cardio", primaryEquipment: "cardio" }),
    makeExercise(2, "Treadmill Run", { targetMuscleGroup: "Unknown", muscleGroup: "Unknown", modality: "cardio", equipment: "cardio", primaryEquipment: "cardio" }),
    makeExercise(3, "Stationary Bike", { targetMuscleGroup: "Unknown", muscleGroup: "Unknown", modality: "cardio", equipment: "cardio", primaryEquipment: "cardio" }),
    makeExercise(4, "Outdoor Walk", { targetMuscleGroup: "Unknown", muscleGroup: "Unknown", modality: "cardio", equipment: "bodyweight", primaryEquipment: "bodyweight" }),
  ];
  const recovery = deriveMuscleRecovery([], exercises).groups;
  const build = (equipment) => buildQuickWorkout({
    goal: "cardio",
    durationMinutes: 30,
    equipment,
    exercises,
    recovery,
    random: () => 0.5,
  });

  const commercial = build(["bodyweight", "cardio", "machine"]);
  assert.ok([2, 3].includes(commercial.plan.exercises[0].exerciseId));
  const home = build(["bodyweight", "cardio"]);
  assert.ok([1, 4].includes(home.plan.exercises[0].exerciseId));
});

test("parses an editable logger draft and rejects malformed planner data", () => {
  const draft = {
    goal: "body_pump",
    durationMinutes: 30,
    estimatedMinutes: 12,
    gymProfileId: 4,
    exercises: [{ exerciseId: 4, exerciseName: "Curl", sets: 2, reps: "12–15", restSeconds: 45, order: 0 }],
  };
  const parsed = parseQuickWorkoutDraft(JSON.stringify(draft));
  assert.equal(parsed.goal, "body_pump");
  assert.equal(parsed.exercises[0].sets, 2);
  assert.equal(parseQuickWorkoutDraft("{bad"), null);
  assert.equal(parseQuickWorkoutDraft(JSON.stringify({ ...draft, exercises: [{ ...draft.exercises[0], exerciseId: -2 }] })), null);
  const target = new URLSearchParams(quickWorkoutDraftPath(draft).split("?")[1]).get("quickPlan");
  assert.deepEqual(parseQuickWorkoutDraft(target), draft);
});
