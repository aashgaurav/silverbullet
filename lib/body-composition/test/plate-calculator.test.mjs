import assert from "node:assert/strict";
import test from "node:test";
import {
  calculatePlateLoad,
  fromMetricWeight,
  toMetricWeight,
} from "../src/index.ts";

test("converts imperial inputs to canonical kilograms for balanced loads", () => {
  const barWeightKg = toMetricWeight(45, "imperial");
  const targetLoadKg = toMetricWeight(135, "imperial");
  const plateWeightKg = toMetricWeight(45, "imperial");
  const result = calculatePlateLoad(barWeightKg, targetLoadKg, [
    { quantity: 2, weightKg: plateWeightKg },
  ]);

  assert.equal(result.status, "reachable");
  assert.deepEqual(
    result.status === "reachable" ? result.plates : [],
    [{ weightKg: 20.412, countPerSide: 1 }],
  );
  assert.equal(
    Number(fromMetricWeight(result.targetPerSideKg, "imperial").toFixed(1)),
    45,
  );
});

test("pools duplicate plate entries before pairing and counting per side", () => {
  const result = calculatePlateLoad(20, 120, [
    { quantity: 2, weightKg: 20 },
    { quantity: 2, weightKg: 20 },
    { quantity: 2, weightKg: 10 },
  ]);

  assert.equal(result.status, "reachable");
  assert.deepEqual(
    result.status === "reachable" ? result.plates : [],
    [
      { weightKg: 20, countPerSide: 2 },
      { weightKg: 10, countPerSide: 1 },
    ],
  );
});

test("reports targets that the available paired plates cannot reach", () => {
  const result = calculatePlateLoad(20, 100, [
    { quantity: 3, weightKg: 20 },
    { quantity: 2, weightKg: 12.5 },
  ]);

  assert.equal(result.status, "unreachable");
});

test("rejects targets lighter than the bar", () => {
  assert.deepEqual(calculatePlateLoad(20, 15, []), {
    status: "invalid",
    reason: "target-below-bar",
  });
});
