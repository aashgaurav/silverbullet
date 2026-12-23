import assert from "node:assert/strict";
import test from "node:test";
import {
  formatProgramEquipment,
  getLegacyProgramOverviewSummary,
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
