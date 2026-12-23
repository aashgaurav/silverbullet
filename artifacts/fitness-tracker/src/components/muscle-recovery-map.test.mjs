import assert from "node:assert/strict";
import test from "node:test";
import { getManualFatigueOverlapGroups, getManualRecoveryGroups, isManualFatigueOverlap, recoveryGroupForAnatomyRegion } from "./muscle-recovery-map.ts";

const recovery = (group, state = "no_history") => ({
  group,
  label: group,
  view: "anterior",
  state,
  lastExposure: state === "recent" ? {
    group,
    occurredAt: "2026-12-23T09:00:00.000Z",
    recoveryHours: 48,
    classification: "compound",
  } : null,
  hoursSinceExposure: state === "recent" ? 1 : null,
  recoveryHours: state === "recent" ? 48 : null,
});

test("maps detailed front and back regions to planner recovery groups", () => {
  assert.equal(recoveryGroupForAnatomyRegion("chest-upper-left"), "chest");
  assert.equal(recoveryGroupForAnatomyRegion("deltoid-rear-right"), "shoulders");
  assert.equal(recoveryGroupForAnatomyRegion("triceps-long-left"), "triceps");
  assert.equal(recoveryGroupForAnatomyRegion("lower-back-erectors-right"), "lowerBack");
  assert.equal(recoveryGroupForAnatomyRegion("hamstrings-medial-left"), "hamstrings");
  assert.equal(recoveryGroupForAnatomyRegion("tibialis-anterior-right"), "calves");
  assert.equal(recoveryGroupForAnatomyRegion("head"), null);
});

test("manual estimates aggregate to the most fatigued state in their planner group", () => {
  const groups = [recovery("chest", "partial"), recovery("biceps", "rested")];
  const updated = getManualRecoveryGroups(groups, {
    "chest-upper-left": "partial",
    "chest-lower-right": "recent",
    "biceps-left": "rested",
  });

  assert.equal(updated[0].state, "recent");
  assert.equal(updated[0].lastExposure, null, "manual estimates do not invent an app workout timestamp");
  assert.equal(updated[1].state, "rested");
});

test("manual estimates leave unselected groups and unknown anatomy unmapped", () => {
  const groups = [recovery("chest"), recovery("lats")];
  const updated = getManualRecoveryGroups(groups, { head: "recent" });

  assert.equal(updated[0], groups[0]);
  assert.equal(updated[1], groups[1]);
  assert.equal(recoveryGroupForAnatomyRegion("head"), null);
});

test("logged and manual fatigue overlap gets the darker recovery treatment", () => {
  const groups = [recovery("chest", "recent"), recovery("biceps", "rested")];
  const manualFatigue = {
    "chest-upper-left": "partial",
    "biceps-left": "rested",
  };

  assert.equal(isManualFatigueOverlap("recent", "partial"), true);
  assert.equal(isManualFatigueOverlap("rested", "recent"), false);
  assert.deepEqual([...getManualFatigueOverlapGroups(groups, manualFatigue)], ["chest"]);
});
