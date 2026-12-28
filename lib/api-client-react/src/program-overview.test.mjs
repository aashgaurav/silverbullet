import assert from "node:assert/strict";
import test from "node:test";
import {
  formatProgramEquipment,
  formatIncompleteRotationWarning,
  getLegacyProgramOverviewSummary,
  getIncompleteRotationBlocks,
  getProgramOverviewSummary,
  getProgramRotationSchedule,
} from "./program-overview.ts";

test("formats the saved equipment context for program summaries", () => {
  assert.equal(formatProgramEquipment({
    setupType: "saved_profile",
    gymProfileId: 8,
    profileName: "Garage Gym",
    availableEquipment: ["bodyweight", "dumbbell", "bands"],
  }), "Garage Gym · Bodyweight, Dumbbells, Resistance bands");
  assert.equal(formatProgramEquipment(null), null);
});

test("summarizes generated plan settings without changing manual program summaries", () => {
  assert.deepEqual(getProgramOverviewSummary({
    goal: "muscle_gain",
    daysPerWeek: 3,
    mesocycleWeeks: 8,
    exerciseVariety: "high",
    sessionMinutes: 35,
    equipmentContext: {
      setupType: "home_gym",
      gymProfileId: null,
      profileName: null,
      availableEquipment: ["bodyweight", "dumbbell"],
    },
  }), [
    "Muscle gain",
    "3 sessions / week",
    "8-week block",
    "35 min / session",
    "High variety",
    "Home gym · Bodyweight, Dumbbells",
  ]);
  assert.deepEqual(getProgramOverviewSummary({
    goal: null,
    daysPerWeek: 3,
    mesocycleWeeks: null,
    exerciseVariety: null,
    sessionMinutes: null,
    equipmentContext: null,
  }), []);
  assert.deepEqual(getLegacyProgramOverviewSummary({
    goal: "muscle_gain",
    daysPerWeek: 3,
    mesocycleWeeks: 8,
    routineCount: 12,
    exerciseVariety: null,
    equipmentContext: {
      setupType: "home_gym",
      gymProfileId: null,
      profileName: "Garage Gym",
      availableEquipment: ["bodyweight"],
    },
  }), ["Muscle gain", "8-week block", "High variety", "Garage Gym"]);
});

test("summarizes saved high-variety routines by week block and session letter", () => {
  const schedule = getProgramRotationSchedule([
    { name: "Full body D", dayOfWeek: "Weeks 3–4 · Workout Day 2" },
    { name: "Full body B", dayOfWeek: "Weeks 1–2 · Workout Day 2" },
    { name: "Full body A", dayOfWeek: "Weeks 1–2 · Workout Day 1" },
    { name: "Full body C", dayOfWeek: "Weeks 3–4 · Workout Day 1" },
    { name: "Full body E", dayOfWeek: "Weeks 5–6 · Workout Day 1" },
  ]);

  assert.deepEqual(schedule, [
    "Weeks 1–2: A/B",
    "Weeks 3–4: C/D",
    "Weeks 5–6: E",
  ]);
  assert.deepEqual(getProgramRotationSchedule([
    { name: "Standard A", dayOfWeek: "Workout Day 1" },
  ]), []);
});

test("identifies missing sessions in incomplete and fully deleted rotation blocks", () => {
  const incomplete = getIncompleteRotationBlocks([
    { name: "Full body A", dayOfWeek: "Weeks 1–2 · Workout Day 1" },
    { name: "Full body B", dayOfWeek: "Weeks 1–2 · Workout Day 2" },
    { name: "Full body B duplicate", dayOfWeek: "Weeks 1–2 · Workout Day 2" },
    { name: "Full body C", dayOfWeek: "Weeks 3–4 · Workout Day 1" },
  ], {
    daysPerWeek: 3,
    mesocycleWeeks: 4,
    exerciseVariety: "high",
  });

  assert.deepEqual(incomplete, [
    {
      startWeek: 1,
      endWeek: 2,
      weekBlock: "Weeks 1–2",
      expectedSessions: 3,
      actualSessions: 2,
      missingSessions: 1,
    },
    {
      startWeek: 3,
      endWeek: 4,
      weekBlock: "Weeks 3–4",
      expectedSessions: 3,
      actualSessions: 1,
      missingSessions: 2,
    },
  ]);
  assert.equal(
    formatIncompleteRotationWarning(incomplete[0]),
    "Incomplete rotation: Weeks 1–2 has 2 of 3 sessions; 1 session is missing. The remaining routines are still available to start.",
  );
  assert.equal(
    formatIncompleteRotationWarning(incomplete[1]),
    "Incomplete rotation: Weeks 3–4 has 1 of 3 sessions; 2 sessions are missing. The remaining routines are still available to start.",
  );

  const missingFinalBlock = getIncompleteRotationBlocks([
    { name: "Full body A", dayOfWeek: "Weeks 1–2 · Workout Day 1" },
    { name: "Full body B", dayOfWeek: "Weeks 1–2 · Workout Day 2" },
    { name: "Full body C", dayOfWeek: "Weeks 1–2 · Workout Day 3" },
    { name: "Full body D", dayOfWeek: "Weeks 3–4 · Workout Day 1" },
    { name: "Full body E", dayOfWeek: "Weeks 3–4 · Workout Day 2" },
    { name: "Full body F", dayOfWeek: "Weeks 3–4 · Workout Day 3" },
  ], {
    daysPerWeek: 3,
    mesocycleWeeks: 6,
    exerciseVariety: "high",
  }).at(-1);

  assert.deepEqual(missingFinalBlock, {
    startWeek: 5,
    endWeek: 6,
    weekBlock: "Weeks 5–6",
    expectedSessions: 3,
    actualSessions: 0,
    missingSessions: 3,
  });
  assert.equal(
    formatIncompleteRotationWarning(missingFinalBlock),
    "Incomplete rotation: Weeks 5–6 has 0 of 3 sessions; 3 sessions are missing. Add a routine to restore this block.",
  );
});

test("does not flag complete rotations or Standard and manual programs", () => {
  const routines = [
    { name: "Full body A", dayOfWeek: "Weeks 1–2 · Workout Day 1" },
    { name: "Full body B", dayOfWeek: "Weeks 1–2 · Workout Day 2" },
    { name: "Full body C", dayOfWeek: "Weeks 1–2 · Workout Day 3" },
  ];
  const highVarietyProgram = {
    daysPerWeek: 3,
    mesocycleWeeks: 2,
    exerciseVariety: "high",
  };

  assert.deepEqual(getIncompleteRotationBlocks(routines, highVarietyProgram), []);
  assert.deepEqual(getIncompleteRotationBlocks(routines, {
    ...highVarietyProgram,
    exerciseVariety: "standard",
  }), []);
  assert.deepEqual(getIncompleteRotationBlocks(routines, {
    ...highVarietyProgram,
    mesocycleWeeks: null,
    exerciseVariety: null,
  }), []);
});
