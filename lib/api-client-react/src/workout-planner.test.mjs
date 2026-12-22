import assert from "node:assert/strict";
import test from "node:test";
import { CreatePlannedProgramBody } from "../../api-zod/src/generated/api.ts";
import {
  buildWorkoutPlan,
  PLANNER_SESSION_MINUTES,
  hasHealthLimitation,
  PLANNER_ADVISORY,
  PLANNER_CLEARANCE_WARNING,
  PLANNER_EQUIPMENT_PRESETS,
  PLANNER_SOURCES,
} from "./workout-planner.ts";

const exercise = (id, name, modality = "strength", primaryEquipment = "bodyweight") => ({
  id,
  name,
  modality,
  primaryEquipment,
  equipment: primaryEquipment,
});

const bodyweightExercises = [
  exercise(1, "Push Up"),
  exercise(2, "Bodyweight Squat"),
  exercise(3, "Glute Bridge"),
  exercise(4, "Reverse Lunge"),
  exercise(5, "Plank", "timed"),
];

test("all supported goals produce the requested number of routines for frequencies 1 through 7", () => {
  const cardioExercises = [
    exercise(11, "Outdoor Walk", "cardio", "cardio"),
    exercise(12, "Stationary Bike", "cardio", "cardio"),
    exercise(13, "Interval Circuit", "hiit", "bodyweight"),
  ];
  const allExercises = [...bodyweightExercises, ...cardioExercises];
  const goals = ["weight_loss", "muscle_gain", "muscle_maintenance", "muscle_endurance", "cardio_capacity"];

  for (const goal of goals) {
    for (let daysPerWeek = 1; daysPerWeek <= 7; daysPerWeek += 1) {
      const availableEquipment = goal === "cardio_capacity" ? ["bodyweight", "cardio"] : ["bodyweight"];
      const result = buildWorkoutPlan({
        goal,
        daysPerWeek,
        sessionMinutes: 35,
        equipmentContext: { setupType: "bodyweight", gymProfileId: null, profileName: null, availableEquipment },
        exercises: allExercises,
      });
      assert.equal(result.reason, null, `${goal} at ${daysPerWeek} sessions`);
      assert.equal(result.plan.routines.length, daysPerWeek);
      assert.equal(result.plan.mesocycleWeeks, goal === "muscle_endurance" ? 6 : 8);
      assert.ok(result.plan.routines.every((routine) => routine.exercises.length >= 2));
    }
  }
});

test("equipment filtering refuses incompatible catalog entries and reports an adjustment path", () => {
  const result = buildWorkoutPlan({
    goal: "muscle_gain",
    daysPerWeek: 3,
    sessionMinutes: 35,
    equipmentContext: { setupType: "bodyweight", gymProfileId: null, profileName: null, availableEquipment: ["bodyweight"] },
    exercises: [
      exercise(1, "Barbell Squat", "strength", "barbell"),
      exercise(2, "Cable Row", "strength", "cable"),
      exercise(3, "Machine Press", "strength", "machine"),
    ],
  });
  assert.equal(result.plan, null);
  assert.equal(result.reason, "insufficient_equipment");
  assert.equal(result.availableExerciseCount, 0);
  assert.ok(PLANNER_EQUIPMENT_PRESETS.home_gym.includes("dumbbell"));
});

test("routine prescriptions use modality-compatible fields and never invent loads", () => {
  const strength = buildWorkoutPlan({
    goal: "muscle_gain",
    daysPerWeek: 1,
    sessionMinutes: 35,
    equipmentContext: { setupType: "bodyweight", gymProfileId: null, profileName: null, availableEquipment: ["bodyweight"] },
    exercises: bodyweightExercises,
  }).plan.routines[0].exercises;
  assert.ok(strength.every((item) => item.reps && item.durationSeconds === undefined && !("weight" in item)));

  const cardio = buildWorkoutPlan({
    goal: "cardio_capacity",
    daysPerWeek: 1,
    sessionMinutes: 35,
    equipmentContext: { setupType: "home_gym", gymProfileId: null, profileName: null, availableEquipment: ["bodyweight", "cardio"] },
    exercises: [
      exercise(11, "Outdoor Walk", "cardio", "cardio"),
      exercise(12, "Stationary Bike", "cardio", "cardio"),
    ],
  }).plan.routines[0].exercises;
  assert.ok(cardio.every((item) => item.durationSeconds > 0 && item.reps === undefined && item.weight === undefined));

  const timed = buildWorkoutPlan({
    goal: "muscle_endurance",
    daysPerWeek: 1,
    sessionMinutes: 35,
    equipmentContext: { setupType: "bodyweight", gymProfileId: null, profileName: null, availableEquipment: ["bodyweight"] },
    exercises: [exercise(21, "Plank", "timed"), exercise(22, "Push Up"), exercise(23, "Bodyweight Squat")],
  }).plan.routines[0].exercises.find((item) => item.exerciseId === 21);
  assert.equal(timed.durationSeconds, 30);
  assert.equal(timed.reps, undefined);
});

test("dedicated cardio is optional for non-cardio goals and only uses compatible exercises", () => {
  const library = [
    ...bodyweightExercises,
    exercise(31, "Outdoor Walk", "cardio", "bodyweight"),
    exercise(32, "Stationary Bike", "cardio", "cardio"),
  ];
  const withoutCardio = buildWorkoutPlan({
    goal: "weight_loss",
    daysPerWeek: 2,
    sessionMinutes: 35,
    equipmentContext: { setupType: "bodyweight", gymProfileId: null, profileName: null, availableEquipment: ["bodyweight"] },
    exercises: library,
  });
  assert.ok(withoutCardio.plan.routines.every((routine) => routine.exercises.every((item) => item.exerciseId !== 31 && item.exerciseId !== 32)));

  const withCardio = buildWorkoutPlan({
    goal: "weight_loss",
    daysPerWeek: 2,
    sessionMinutes: 35,
    includeCardio: true,
    equipmentContext: { setupType: "bodyweight", gymProfileId: null, profileName: null, availableEquipment: ["bodyweight"] },
    exercises: library,
  });
  assert.equal(withCardio.compatibleCardioExerciseCount, 1);
  assert.ok(withCardio.plan.routines.every((routine) => routine.exercises.some((item) => item.exerciseId === 31 && item.durationSeconds === 600)));
  assert.ok(withCardio.plan.routines.every((routine) => routine.exercises.every((item) => item.exerciseId !== 32)));
});

test("session time changes exercise and set volume while estimates expose their components", () => {
  const equipmentContext = { setupType: "bodyweight", gymProfileId: null, profileName: null, availableEquipment: ["bodyweight"] };
  const short = buildWorkoutPlan({ goal: "muscle_gain", daysPerWeek: 3, sessionMinutes: 35, equipmentContext, exercises: bodyweightExercises }).plan;
  const long = buildWorkoutPlan({ goal: "muscle_gain", daysPerWeek: 3, sessionMinutes: 50, equipmentContext, exercises: bodyweightExercises }).plan;
  const shortRoutine = short.routines[0];
  const longRoutine = long.routines[0];
  const totalSets = (routine) => routine.exercises.reduce((sum, item) => sum + item.sets, 0);

  assert.ok(longRoutine.exercises.length > shortRoutine.exercises.length || totalSets(longRoutine) > totalSets(shortRoutine));
  assert.equal(shortRoutine.timeEstimate.targetMinutes, 35);
  assert.equal(shortRoutine.timeEstimate.warmupMinutes, 5);
  assert.ok(shortRoutine.timeEstimate.exerciseMinutes > 0);
  assert.ok(shortRoutine.timeEstimate.restMinutes > 0);
  assert.ok(shortRoutine.timeEstimate.transitionMinutes > 0);
  assert.equal(shortRoutine.timeEstimate.totalMinutes,
    shortRoutine.timeEstimate.warmupMinutes
    + shortRoutine.timeEstimate.exerciseMinutes
    + shortRoutine.timeEstimate.restMinutes
    + shortRoutine.timeEstimate.transitionMinutes);
  assert.match(short.timeEstimateAssumptions, /seconds per repetition/);
});

test("short targets preserve the goal minimum and report when it exceeds the target", () => {
  const result = buildWorkoutPlan({
    goal: "muscle_gain",
    daysPerWeek: 1,
    sessionMinutes: 15,
    includeCardio: true,
    equipmentContext: { setupType: "bodyweight", gymProfileId: null, profileName: null, availableEquipment: ["bodyweight"] },
    exercises: [...bodyweightExercises, exercise(31, "Outdoor Walk", "cardio", "bodyweight")],
  });
  assert.ok(result.plan.routines[0].exercises.filter((item) => item.exerciseId !== 31).every((item) => item.sets >= 2));
  assert.ok(result.plan.routines[0].timeEstimate.overTargetMinutes > 0);
});

test("invalid session durations are rejected and cardio-capacity plans remain cardio-only", () => {
  const invalid = buildWorkoutPlan({
    goal: "muscle_gain",
    daysPerWeek: 3,
    sessionMinutes: PLANNER_SESSION_MINUTES.min - 1,
    equipmentContext: { setupType: "bodyweight", gymProfileId: null, profileName: null, availableEquipment: ["bodyweight"] },
    exercises: bodyweightExercises,
  });
  assert.equal(invalid.reason, "duration");

  const cardio = buildWorkoutPlan({
    goal: "cardio_capacity",
    daysPerWeek: 1,
    sessionMinutes: 50,
    includeCardio: true,
    equipmentContext: { setupType: "home_gym", gymProfileId: null, profileName: null, availableEquipment: ["bodyweight", "cardio"] },
    exercises: [exercise(11, "Outdoor Walk", "cardio", "cardio"), exercise(12, "Stationary Bike", "cardio", "cardio")],
  }).plan.routines[0];
  assert.ok(cardio.exercises.every((item) => item.durationSeconds > 0 && item.reps === undefined));
  assert.ok(cardio.exercises.every((item) => item.durationSeconds >= 10 * 60));
  assert.equal(cardio.timeEstimate.totalMinutes, 50);
});

test("health flags only control transient warning text and are not accepted as program data", () => {
  assert.equal(hasHealthLimitation({ highBloodPressure: false, heartOrCirculatoryCondition: false, otherLimitation: false }), false);
  assert.equal(hasHealthLimitation({ highBloodPressure: true, heartOrCirculatoryCondition: false, otherLimitation: false }), true);
  assert.match(PLANNER_ADVISORY, /not medical advice/);
  assert.match(PLANNER_CLEARANCE_WARNING, /healthcare professional/);

  const parsed = CreatePlannedProgramBody.parse({
    name: "Planner test",
    daysPerWeek: 1,
    goal: "muscle_gain",
    mesocycleWeeks: 8,
    equipmentContext: { setupType: "bodyweight", gymProfileId: null, profileName: null, availableEquipment: ["bodyweight"] },
    routines: [{ name: "Full body A", exercises: [{ exerciseId: 1, sets: 3, reps: "8–12", order: 0 }] }],
    healthScreen: { highBloodPressure: true },
  });
  assert.equal("healthScreen" in parsed, false);
  assert.ok(PLANNER_SOURCES.length >= 3);
});
