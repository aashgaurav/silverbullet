import assert from "node:assert/strict";
import test from "node:test";
import {
  calculatePlateLoad,
  formatWeight,
  fromMetricWeight,
  getEditableEquipmentWeight,
  toMetricWeight,
  toStoredEquipmentWeight,
} from "../src/index.ts";

test("formats equipment and plate weights in the selected unit", () => {
  assert.equal(formatWeight(20.412, "kg", 1, "en-US"), "20.4 kg");
  assert.equal(formatWeight(20.412, "lb", 1, "en-US"), "45 lb");
  assert.equal(getEditableEquipmentWeight(20.412, "kg"), "20.412");
  assert.equal(getEditableEquipmentWeight(20.412, "lb"), "45");
});

test("editing an unchanged equipment weight preserves its exact saved kilogram value", () => {
  for (const originalWeightKg of [20.412, 12.3456789]) {
    for (const unit of ["kg", "lb"]) {
      const editValue = getEditableEquipmentWeight(originalWeightKg, unit);
      assert.equal(
        toStoredEquipmentWeight(editValue, unit, originalWeightKg),
        originalWeightKg,
        `An unchanged ${unit} edit should preserve ${originalWeightKg} kg exactly`,
      );
    }
  }

  assert.equal(toStoredEquipmentWeight("50", "lb", 20.412), toMetricWeight(50, "lb"));
  assert.equal(toStoredEquipmentWeight("", "lb", 20.412), null);
});

test("equivalent kilogram and pound plate setups calculate the same load without changing inventory", () => {
  const kgInventory = [
    { quantity: 4, weightKg: 20 },
    { quantity: 4, weightKg: 10 },
  ];
  const inventoryBeforeCalculation = structuredClone(kgInventory);
  const kilogramResult = calculatePlateLoad(20, 60, kgInventory);

  const poundBar = fromMetricWeight(20, "lb");
  const poundTarget = fromMetricWeight(60, "lb");
  const poundInventory = kgInventory.map((item) => ({
    ...item,
    weightKg: toMetricWeight(fromMetricWeight(item.weightKg, "lb"), "lb"),
  }));
  const poundsBeforeCalculation = structuredClone(poundInventory);
  const poundResult = calculatePlateLoad(
    toMetricWeight(poundBar, "lb"),
    toMetricWeight(poundTarget, "lb"),
    poundInventory,
  );

  assert.deepEqual(poundResult, kilogramResult);
  assert.equal(kilogramResult.status, "reachable");
  if (kilogramResult.status === "reachable") {
    assert.equal(formatWeight(kilogramResult.plates[0].weightKg, "kg", 1, "en-US"), "20 kg");
    assert.equal(formatWeight(kilogramResult.plates[0].weightKg, "lb", 1, "en-US"), "44.1 lb");
  }
  assert.deepEqual(kgInventory, inventoryBeforeCalculation);
  assert.deepEqual(poundInventory, poundsBeforeCalculation);
});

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
