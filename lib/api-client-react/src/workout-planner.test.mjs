import assert from "node:assert/strict";
import test from "node:test";
import { CreatePlannedProgramBody, CreateProgramBody } from "../../api-zod/src/generated/api.ts";
import {
  buildWorkoutPlan,
  PLANNER_SESSION_MINUTES,
  hasHealthLimitation,
  PLANNER_ADVISORY,
  PLANNER_CLEARANCE_WARNING,
  PLANNER_EQUIPMENT_PRESETS,
  PLANNER_SOURCES,
  getOptionalCardioAvailability,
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
  ...Array.from({ length: 36 }, (_, index) => exercise(index + 6, `Bodyweight movement ${index + 6}`)),
];

test("all supported goals produce distinct weekly routines for frequencies 1 through 6", () => {
  const cardioExercises = Array.from({ length: 24 }, (_, index) =>
    exercise(index + 101, `Cardio option ${index + 1}`, "cardio", "cardio"));
  const allExercises = [...bodyweightExercises, ...cardioExercises];
  const goals = ["weight_loss", "muscle_gain", "muscle_maintenance", "muscle_endurance", "cardio_capacity"];

  for (const goal of goals) {
    for (let daysPerWeek = 1; daysPerWeek <= 6; daysPerWeek += 1) {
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
      assert.equal(result.plan.weeklySchedule.filter((label) => label.startsWith("Workout Day")).length, daysPerWeek);
      assert.equal(result.plan.weeklySchedule.filter((label) => label === "Rest Day").length, 7 - daysPerWeek);
      assert.equal(result.plan.mesocycleWeeks, goal === "muscle_endurance" ? 6 : 8);
      assert.ok(result.plan.routines.every((routine) => routine.exercises.length >= 2));
      const exerciseIds = result.plan.routines.flatMap((routine) => routine.exercises.map((item) => item.exerciseId));
      assert.equal(new Set(exerciseIds).size, exerciseIds.length, `${goal} at ${daysPerWeek} sessions repeats within a week`);
    }
  }
});

test("weekly schedules label workout and rest days without weekday names", () => {
  const equipmentContext = { setupType: "bodyweight", gymProfileId: null, profileName: null, availableEquipment: ["bodyweight"] };
  const expectedSchedules = new Map([
    [3, ["Workout Day 1", "Rest Day", "Workout Day 2", "Rest Day", "Workout Day 3", "Rest Day", "Rest Day"]],
    [4, ["Workout Day 1", "Workout Day 2", "Rest Day", "Workout Day 3", "Workout Day 4", "Rest Day", "Rest Day"]],
    [6, ["Workout Day 1", "Workout Day 2", "Workout Day 3", "Rest Day", "Workout Day 4", "Workout Day 5", "Workout Day 6"]],
  ]);

  for (const [daysPerWeek, expectedSchedule] of expectedSchedules) {
    const result = buildWorkoutPlan({
      goal: "muscle_gain",
      daysPerWeek,
      sessionMinutes: 35,
      equipmentContext,
      exercises: bodyweightExercises,
      random: () => 0,
    });

    assert.deepEqual(result.plan.weeklySchedule, expectedSchedule);
    assert.match(result.plan.weeklyStructure, new RegExp(expectedSchedule.join(" · ")));
    assert.deepEqual(
      result.plan.routines.map((routine) => routine.dayOfWeek),
      expectedSchedule.filter((label) => label.startsWith("Workout Day")),
    );
    assert.ok(result.plan.routines.every((routine) => !/Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday/.test(routine.dayOfWeek)));
  }

  const sixSessionPlan = buildWorkoutPlan({
    goal: "muscle_gain",
    daysPerWeek: 6,
    sessionMinutes: 35,
    equipmentContext,
    exercises: bodyweightExercises,
    random: () => 0,
  });
  assert.match(sixSessionPlan.plan.weeklyStructure, /rest days between workouts are recommended/i);
  assert.match(sixSessionPlan.plan.weeklyStructure, /one full rest day/i);
});

test("generated plans reject seven sessions while manual programs remain unchanged", () => {
  const result = buildWorkoutPlan({
    goal: "muscle_gain",
    daysPerWeek: 7,
    sessionMinutes: 35,
    equipmentContext: { setupType: "bodyweight", gymProfileId: null, profileName: null, availableEquipment: ["bodyweight"] },
    exercises: bodyweightExercises,
  });

  assert.equal(result.reason, "frequency");
  assert.doesNotThrow(() => CreateProgramBody.parse({ name: "Manual plan", daysPerWeek: 7 }));
});

test("standard variety reuses a random, non-overlapping set of routines each week", () => {
  const result = buildWorkoutPlan({
    goal: "muscle_gain",
    exerciseVariety: "standard",
    daysPerWeek: 3,
    sessionMinutes: 35,
    equipmentContext: { setupType: "bodyweight", gymProfileId: null, profileName: null, availableEquipment: ["bodyweight"] },
    exercises: bodyweightExercises,
    random: () => 0,
  });

  assert.equal(result.plan.exerciseVariety, "standard");
  assert.equal(result.plan.routines.length, 3);
  assert.deepEqual(result.plan.routines.map((routine) => routine.name), ["Full body A", "Full body B", "Full body C"]);
  assert.match(result.plan.weeklyStructure, /same distinct weekly routines repeat/);
  assert.ok(result.plan.routines.every((routine) => routine.exercises.length >= 3));
  assert.notDeepEqual(
    result.plan.routines[0].exercises.slice(0, 3).map((item) => item.exerciseId),
    [1, 2, 3],
    "exercise selection should not use the first catalog entries in order",
  );
  const ids = result.plan.routines.flatMap((routine) => routine.exercises.map((item) => item.exerciseId));
  assert.equal(new Set(ids).size, ids.length);
});

test("high variety rotates distinct weekly routines every two weeks through the mesocycle", () => {
  const result = buildWorkoutPlan({
    goal: "muscle_gain",
    exerciseVariety: "high",
    daysPerWeek: 3,
    sessionMinutes: 35,
    equipmentContext: { setupType: "bodyweight", gymProfileId: null, profileName: null, availableEquipment: ["bodyweight"] },
    exercises: bodyweightExercises,
    random: () => 0.25,
  });

  assert.equal(result.plan.exerciseVariety, "high");
  assert.equal(result.plan.routines.length, 12);
  assert.deepEqual(result.plan.routines.slice(0, 3).map((routine) => routine.name), ["Full body A", "Full body B", "Full body C"]);
  assert.deepEqual(result.plan.routines.slice(3, 6).map((routine) => routine.name), ["Full body D", "Full body E", "Full body F"]);
  assert.match(result.plan.routines[0].dayOfWeek, /Weeks 1–2/);
  assert.match(result.plan.routines[3].dayOfWeek, /Weeks 3–4/);
  assert.match(result.plan.routines[9].dayOfWeek, /Weeks 7–8/);
  assert.match(result.plan.weeklyStructure, /Weeks 1–2: A\/B\/C; Weeks 3–4: D\/E\/F; Weeks 5–6: G\/H\/I; Weeks 7–8: J\/K\/L/);
  for (let offset = 0; offset < result.plan.routines.length; offset += 3) {
    const block = result.plan.routines.slice(offset, offset + 3);
    const ids = block.flatMap((routine) => routine.exercises.map((item) => item.exerciseId));
    assert.equal(new Set(ids).size, ids.length, `rotation block ${offset / 3 + 1} repeats an exercise within its week`);
  }
  for (let sessionIndex = 0; sessionIndex < 3; sessionIndex += 1) {
    const first = result.plan.routines[sessionIndex].exercises.map((item) => item.exerciseId).sort();
    const next = result.plan.routines[sessionIndex + 3].exercises.map((item) => item.exerciseId).sort();
    assert.notDeepEqual(first, next, `session ${sessionIndex + 1} did not change between two-week blocks`);
  }
  const savedInput = CreatePlannedProgramBody.parse({
    name: "High variety test",
    daysPerWeek: result.plan.daysPerWeek,
    goal: result.plan.goal,
    mesocycleWeeks: result.plan.mesocycleWeeks,
    exerciseVariety: result.plan.exerciseVariety,
    sessionMinutes: result.plan.routines[0].timeEstimate.targetMinutes,
    equipmentContext: { setupType: "bodyweight", gymProfileId: null, profileName: null, availableEquipment: ["bodyweight"] },
    routines: result.plan.routines.map((routine) => ({
      name: routine.name,
      dayOfWeek: routine.dayOfWeek,
      exercises: routine.exercises.map(({ exerciseId, sets, reps, durationSeconds, restSeconds, order }) => ({
        exerciseId,
        sets,
        ...(reps === undefined ? {} : { reps }),
        ...(durationSeconds === undefined ? {} : { durationSeconds }),
        ...(restSeconds === undefined ? {} : { restSeconds }),
        order,
      })),
    })),
  });
  assert.equal(savedInput.routines.length, 12);
  assert.equal(savedInput.exerciseVariety, "high");
  assert.equal(savedInput.sessionMinutes, 35);
  assert.throws(() => CreatePlannedProgramBody.parse({ ...savedInput, daysPerWeek: 7 }));
});

test("high variety supports a shorter final block and rejects routines that cannot change lists", () => {
  const equipmentContext = { setupType: "bodyweight", gymProfileId: null, profileName: null, availableEquipment: ["bodyweight"] };
  const shortFinalBlock = buildWorkoutPlan({
    goal: "muscle_endurance",
    exerciseVariety: "high",
    daysPerWeek: 1,
    sessionMinutes: 35,
    equipmentContext,
    exercises: bodyweightExercises,
    random: () => 0,
  });
  assert.equal(shortFinalBlock.reason, null);
  assert.equal(shortFinalBlock.plan.mesocycleWeeks, 6);
  assert.equal(shortFinalBlock.plan.routines.length, 3);
  assert.match(shortFinalBlock.plan.routines.at(-1).dayOfWeek, /Weeks 5–6/);
  assert.match(shortFinalBlock.plan.weeklyStructure, /Weeks 5–6: C/);

  const smallCandidatePool = bodyweightExercises.filter((item) => item.modality !== "timed").slice(0, 4);
  const standardFromSmallPool = buildWorkoutPlan({
    goal: "muscle_gain",
    exerciseVariety: "standard",
    daysPerWeek: 1,
    sessionMinutes: 35,
    equipmentContext,
    exercises: smallCandidatePool,
    random: () => 0,
  });
  assert.equal(standardFromSmallPool.reason, null);

  const limitedRotationPool = buildWorkoutPlan({
    goal: "muscle_gain",
    exerciseVariety: "high",
    daysPerWeek: 1,
    sessionMinutes: 35,
    equipmentContext,
    exercises: smallCandidatePool,
    random: () => 0,
  });
  assert.equal(limitedRotationPool.plan, null);
  assert.equal(limitedRotationPool.reason, "insufficient_variety");
});

test("planner explains when the library cannot support weekly uniqueness or high rotation", () => {
  const equipmentContext = { setupType: "bodyweight", gymProfileId: null, profileName: null, availableEquipment: ["bodyweight"] };
  const sixExercises = bodyweightExercises.slice(0, 6);
  const standard = buildWorkoutPlan({
    goal: "muscle_gain",
    exerciseVariety: "standard",
    daysPerWeek: 3,
    sessionMinutes: 35,
    equipmentContext,
    exercises: sixExercises,
  });
  assert.equal(standard.plan, null);
  assert.equal(standard.reason, "insufficient_variety");
  assert.equal(standard.requiredExerciseCount, 9);

  const high = buildWorkoutPlan({
    goal: "muscle_gain",
    exerciseVariety: "high",
    daysPerWeek: 2,
    sessionMinutes: 35,
    equipmentContext,
    exercises: sixExercises,
  });
  assert.equal(high.plan, null);
  assert.equal(high.reason, "insufficient_variety");
  assert.equal(high.requiredExerciseCount, 7);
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
    exercise(501, "Outdoor Walk", "cardio", "bodyweight"),
    exercise(503, "Bodyweight Cardio Circuit", "cardio", "bodyweight"),
    exercise(502, "Stationary Bike", "cardio", "cardio"),
  ];
  const withoutCardio = buildWorkoutPlan({
    goal: "weight_loss",
    daysPerWeek: 2,
    sessionMinutes: 35,
    equipmentContext: { setupType: "bodyweight", gymProfileId: null, profileName: null, availableEquipment: ["bodyweight"] },
    exercises: library,
  });
  assert.ok(withoutCardio.plan.routines.every((routine) => routine.exercises.every((item) => item.exerciseId !== 501 && item.exerciseId !== 502 && item.exerciseId !== 503)));

  const withCardio = buildWorkoutPlan({
    goal: "weight_loss",
    daysPerWeek: 2,
    sessionMinutes: 35,
    includeCardio: true,
    equipmentContext: { setupType: "bodyweight", gymProfileId: null, profileName: null, availableEquipment: ["bodyweight"] },
    exercises: library,
  });
  assert.equal(withCardio.compatibleCardioExerciseCount, 2);
  assert.ok(withCardio.plan.routines.every((routine) => routine.exercises.some((item) => [501, 503].includes(item.exerciseId) && item.durationSeconds === 600)));
  assert.ok(withCardio.plan.routines.every((routine) => routine.exercises.every((item) => item.exerciseId !== 502)));
  const includedCardio = withCardio.plan.routines.map((routine) => routine.exercises.find((item) => [501, 503].includes(item.exerciseId)).exerciseId);
  assert.equal(new Set(includedCardio).size, includedCardio.length);
});

test("optional cardio availability stays visible and only requires one compatible option", () => {
  const library = [
    exercise(501, "Outdoor Walk", "cardio", "bodyweight"),
    exercise(502, "Stationary Bike", "cardio", "cardio"),
  ];
  const bodyweightStatus = getOptionalCardioAvailability("muscle_gain", 3, ["bodyweight"], library);
  assert.equal(bodyweightStatus.showOption, true);
  assert.equal(bodyweightStatus.canInclude, true);
  assert.equal(bodyweightStatus.compatibleExerciseCount, 1);
  assert.equal(bodyweightStatus.requiredExerciseCount, 1);

  const homeGymStatus = getOptionalCardioAvailability("weight_loss", 1, ["bodyweight", "cardio"], library);
  assert.equal(homeGymStatus.showOption, true);
  assert.equal(homeGymStatus.canInclude, true);
  assert.equal(homeGymStatus.compatibleExerciseCount, 2);

  const cardioGoalStatus = getOptionalCardioAvailability("cardio_capacity", 1, ["cardio"], library);
  assert.equal(cardioGoalStatus.showOption, false);
  assert.equal(cardioGoalStatus.canInclude, false);
});

test("optional cardio can be reused across weekly sessions when only one exercise matches", () => {
  const cardio = exercise(601, "Outdoor Walk", "cardio", "bodyweight");
  const result = buildWorkoutPlan({
    goal: "muscle_gain",
    daysPerWeek: 3,
    sessionMinutes: 35,
    includeCardio: true,
    equipmentContext: { setupType: "bodyweight", gymProfileId: null, profileName: null, availableEquipment: ["bodyweight"] },
    exercises: [...bodyweightExercises, cardio],
  });

  assert.ok(result.plan);
  assert.equal(result.compatibleCardioExerciseCount, 1);
  assert.ok(result.plan.routines.every((routine) =>
    routine.exercises.some((item) => item.exerciseId === cardio.id && item.durationSeconds === 600)));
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
