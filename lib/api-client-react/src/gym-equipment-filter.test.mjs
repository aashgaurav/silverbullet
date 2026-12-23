import assert from "node:assert/strict";
import test from "node:test";

import { matchesGymEquipment } from "./gym-equipment-filter.ts";

const gym = (equipmentItems) => ({ equipmentItems });
const item = (equipmentType, label) => ({ equipmentType, label });

test("matches equipment categories and custom inventory labels", () => {
  const profile = gym([
    item("dumbbell", "Adjustable PowerBlocks"),
    item("other", "Wall pulley"),
  ]);

  assert.equal(matchesGymEquipment({ equipment: "dumbbell" }, profile), true);
  assert.equal(matchesGymEquipment({ equipment: "Adjustable PowerBlocks" }, profile), true);
  assert.equal(matchesGymEquipment({ primaryEquipment: "wall pulley" }, profile), true);
});

test("keeps exercises with unspecified equipment visible", () => {
  assert.equal(matchesGymEquipment({ equipment: null, primaryEquipment: null }, gym([])), true);
  assert.equal(matchesGymEquipment({ equipment: "barbell" }, gym([])), false);
});

test("does not filter when no gym profile is selected", () => {
  assert.equal(matchesGymEquipment({ equipment: "barbell" }, undefined), true);
});

test("normalizes label whitespace and type separators", () => {
  assert.equal(
    matchesGymEquipment({ equipment: "foam roller" }, gym([item("foam_roller", "Foam roller")])),
    true,
  );
});
