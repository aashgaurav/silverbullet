import assert from "node:assert/strict";
import test from "node:test";
import { auditedStaticHoldCount, isStaticHoldExercise } from "./static-holds";

test("classifies audited static hold variants as timed", () => {
  for (const name of [
    "Bodyweight Forearm Plank",
    "Ring Side Plank",
    "Bodyweight Wall Sit",
    "Bodyweight Hollow Body Hold",
    "Ring Dead Hang",
    "Climbing Rope Dead Hang",
    "Bodyweight Isometric Split Squat Hold",
    "Dumbbell Crush Grip Hollow Body Hold",
    "Single Arm Kettlebell Bottoms Up Copenhagen Plank",
    "Ring Support Hold",
    "Bodyweight Full Planche",
    "Ring Advanced Tuck Front Lever",
    "Bodyweight Bear Plank",
    "Spanish Squat Hold",
  ]) {
    assert.equal(isStaticHoldExercise(name), true, `${name} should be timed`);
  }
  assert.ok(auditedStaticHoldCount >= 40);
});

test("does not classify dynamic plank, hollow-body, wall-sit, or pressing moves", () => {
  for (const name of [
    "Bodyweight Side Plank Reach Through",
    "Bodyweight Hollow Body Rock",
    "Bodyweight Alternating Single Leg Wall Sit",
    "Alternating Single Arm Kettlebell Plank Pull Through",
    "Bodyweight Forearm Plank Alternating Knee to Elbow",
    "Bar Tuck Front Lever Pull Up",
    "Ring Tuck Back Lever with Alternating Single Leg Extensions",
    "Bodyweight Isometric Split Squat Calf Raise",
    "Bodyweight Superman",
  ]) {
    assert.equal(isStaticHoldExercise(name), false, `${name} should remain rep-based`);
  }
});
