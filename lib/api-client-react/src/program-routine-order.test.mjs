import assert from "node:assert/strict";
import test from "node:test";
import { orderProgramRoutines } from "./program-routine-order.ts";

const highVarietyProgram = {
  daysPerWeek: 4,
  mesocycleWeeks: 8,
  routineCount: 16,
};

test("orders high-variety routines by week block and session day", () => {
  const routines = [
    { name: "Full body H", dayOfWeek: "Weeks 3–4 · Thursday" },
    { name: "Full body I", dayOfWeek: "Weeks 5–6 · Monday" },
    { name: "Full body O", dayOfWeek: "Weeks 7–8 · Wednesday" },
    { name: "Full body A", dayOfWeek: "Weeks 1–2 · Monday" },
    { name: "Full body P", dayOfWeek: "Weeks 7–8 · Thursday" },
    { name: "Full body B", dayOfWeek: "Weeks 1–2 · Tuesday" },
    { name: "Full body C", dayOfWeek: "Weeks 1–2 · Wednesday" },
    { name: "Full body D", dayOfWeek: "Weeks 1–2 · Thursday" },
  ];
  const original = [...routines];

  const ordered = orderProgramRoutines(routines, highVarietyProgram);

  assert.deepEqual(ordered.map((routine) => routine.name), [
    "Full body A",
    "Full body B",
    "Full body C",
    "Full body D",
    "Full body H",
    "Full body I",
    "Full body O",
    "Full body P",
  ]);
  assert.deepEqual(routines, original);
});

test("keeps standard and manual routine order unchanged", () => {
  const routines = [
    { name: "Pull", dayOfWeek: "Friday" },
    { name: "Push", dayOfWeek: "Monday" },
  ];

  assert.deepEqual(orderProgramRoutines(routines, {
    ...highVarietyProgram,
    routineCount: 4,
  }), routines);
  assert.deepEqual(orderProgramRoutines(routines, {
    ...highVarietyProgram,
    mesocycleWeeks: null,
  }), routines);
});

test("orders generated routine names by letter when day labels are unavailable", () => {
  const routines = [
    { name: "Full body C", dayOfWeek: "Weeks 1-2" },
    { name: "Full body A", dayOfWeek: "Weeks 1-2" },
    { name: "Full body B", dayOfWeek: "Weeks 1-2" },
  ];

  assert.deepEqual(
    orderProgramRoutines(routines, highVarietyProgram).map((routine) => routine.name),
    ["Full body A", "Full body B", "Full body C"],
  );
});

test("uses the workout-day slot when a generated routine has been renamed", () => {
  const routines = [
    { name: "Thursday workout", dayOfWeek: "Weeks 1–2 · Workout Day 4" },
    { name: "Monday workout", dayOfWeek: "Weeks 1–2 · Workout Day 1" },
    { name: "Tuesday workout", dayOfWeek: "Weeks 1–2 · Workout Day 2" },
  ];

  assert.deepEqual(
    orderProgramRoutines(routines, {
      daysPerWeek: 4,
      mesocycleWeeks: 8,
      routineCount: 16,
    }).map((routine) => routine.name),
    ["Monday workout", "Tuesday workout", "Thursday workout"],
  );
});
