import assert from "node:assert/strict";
import { and, eq } from "drizzle-orm";
import { UpdateProfileBody } from "@workspace/api-zod";
import { db, profileTable } from "@workspace/db";
import {
  calculateBodyComposition,
  fromMetricDistance,
  fromMetricLength,
  fromMetricWeight,
  toMetricDistance,
  toMetricLength,
  toMetricWeight,
} from "@workspace/body-composition";
import { legacyUnitDefaults, resolveProfileUnitPreferences } from "../lib/profile-unit-preferences";
import { ensureProfile } from "../routes/profile";

async function runTests() {
  assert.deepEqual(legacyUnitDefaults("metric"), {
    weightUnit: "kg",
    distanceUnit: "km",
    bodyMeasurementUnit: "cm",
  });
  assert.deepEqual(legacyUnitDefaults("imperial"), {
    weightUnit: "lb",
    distanceUnit: "mi",
    bodyMeasurementUnit: "in",
  });

  const legacyUpdate = resolveProfileUnitPreferences({
    unitSystem: "metric",
    weightUnit: "kg",
    distanceUnit: "km",
    bodyMeasurementUnit: "cm",
  }, { unitSystem: "imperial" });
  assert.deepEqual(legacyUpdate, {
    weightUnit: "lb",
    distanceUnit: "mi",
    bodyMeasurementUnit: "in",
    unitSystem: "imperial",
  });

  const independentUpdate = resolveProfileUnitPreferences({
    unitSystem: "imperial",
    weightUnit: "lb",
    distanceUnit: "mi",
    bodyMeasurementUnit: "in",
  }, { weightUnit: "kg" });
  assert.deepEqual(independentUpdate, {
    weightUnit: "kg",
    distanceUnit: "mi",
    bodyMeasurementUnit: "in",
    unitSystem: "metric",
  });

  const legacyDefaultedPartial = resolveProfileUnitPreferences({
    unitSystem: "imperial",
    weightUnit: null,
    distanceUnit: null,
    bodyMeasurementUnit: null,
  }, { distanceUnit: "km" });
  assert.deepEqual(legacyDefaultedPartial, {
    weightUnit: "lb",
    distanceUnit: "km",
    bodyMeasurementUnit: "in",
    unitSystem: "imperial",
  });

  assert.equal(UpdateProfileBody.safeParse({ weightUnit: "lb", distanceUnit: "mi", bodyMeasurementUnit: "in" }).success, true);
  assert.equal(UpdateProfileBody.safeParse({ weightUnit: "stone" }).success, false);
  assert.equal(UpdateProfileBody.safeParse({ distanceUnit: "yards" }).success, false);
  assert.equal(UpdateProfileBody.safeParse({ bodyMeasurementUnit: "feet" }).success, false);

  const inputKg = 73.4;
  const inputKm = 8.25;
  const inputCm = 172.5;
  const pounds = fromMetricWeight(inputKg, "lb");
  const miles = fromMetricDistance(inputKm, "mi");
  const inches = fromMetricLength(inputCm, "in");
  assert.ok(Math.abs(toMetricWeight(pounds, "lb") - inputKg) < 1e-9);
  assert.ok(Math.abs(toMetricDistance(miles, "mi") - inputKm) < 1e-9);
  assert.ok(Math.abs(toMetricLength(inches, "in") - inputCm) < 1e-9);

  const metricEstimate = calculateBodyComposition({
    biologicalSex: "male",
    weight: inputKg,
    weightUnit: "kg",
    height: inputCm,
    bodyMeasurementUnit: "cm",
    neck: 38,
    waist: 84,
  });
  const mixedUnitEstimate = calculateBodyComposition({
    biologicalSex: "male",
    weight: pounds,
    weightUnit: "lb",
    height: inches,
    bodyMeasurementUnit: "in",
    neck: fromMetricLength(38, "in"),
    waist: fromMetricLength(84, "in"),
  });
  assert.ok(Math.abs((metricEstimate.bodyFatPercent ?? 0) - (mixedUnitEstimate.bodyFatPercent ?? 0)) < 1e-9);

  const userId = `unit_preferences_test_${Date.now()}`;
  try {
    await db.insert(profileTable).values({
      userId,
      name: "Legacy profile",
      unitSystem: "imperial",
      weightUnit: null,
      distanceUnit: null,
      bodyMeasurementUnit: null,
    });
    const migrated = await ensureProfile(userId);
    assert.equal(migrated.weightUnit, "lb");
    assert.equal(migrated.distanceUnit, "mi");
    assert.equal(migrated.bodyMeasurementUnit, "in");

    const selected = resolveProfileUnitPreferences(migrated, { weightUnit: "kg", bodyMeasurementUnit: "cm" });
    await db.update(profileTable)
      .set(selected)
      .where(and(eq(profileTable.id, migrated.id), eq(profileTable.userId, userId)));
    const [saved] = await db.select().from(profileTable).where(eq(profileTable.id, migrated.id));
    assert.equal(saved.weightUnit, "kg");
    assert.equal(saved.distanceUnit, "mi");
    assert.equal(saved.bodyMeasurementUnit, "cm");
    assert.equal(saved.unitSystem, "metric");
  } finally {
    await db.delete(profileTable).where(eq(profileTable.userId, userId));
  }
}

await runTests();
