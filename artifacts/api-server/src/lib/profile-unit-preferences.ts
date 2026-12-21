export type WeightUnit = "kg" | "lb";
export type DistanceUnit = "km" | "mi";
export type BodyMeasurementUnit = "cm" | "in";
export type LegacyUnitSystem = "metric" | "imperial";

export function legacyUnitDefaults(unitSystem: string): {
  weightUnit: WeightUnit;
  distanceUnit: DistanceUnit;
  bodyMeasurementUnit: BodyMeasurementUnit;
} {
  return unitSystem === "imperial"
    ? { weightUnit: "lb", distanceUnit: "mi", bodyMeasurementUnit: "in" }
    : { weightUnit: "kg", distanceUnit: "km", bodyMeasurementUnit: "cm" };
}

export function resolveProfileUnitPreferences(
  current: {
    unitSystem: string;
    weightUnit?: string | null;
    distanceUnit?: string | null;
    bodyMeasurementUnit?: string | null;
  },
  update: {
    unitSystem?: LegacyUnitSystem;
    weightUnit?: WeightUnit;
    distanceUnit?: DistanceUnit;
    bodyMeasurementUnit?: BodyMeasurementUnit;
  },
) {
  const legacyDefaults = update.unitSystem === undefined ? null : legacyUnitDefaults(update.unitSystem);
  const currentDefaults = legacyUnitDefaults(current.unitSystem);
  const weightUnit = update.weightUnit ?? legacyDefaults?.weightUnit ?? current.weightUnit ?? currentDefaults.weightUnit;
  return {
    weightUnit,
    distanceUnit: update.distanceUnit ?? legacyDefaults?.distanceUnit ?? current.distanceUnit ?? currentDefaults.distanceUnit,
    bodyMeasurementUnit: update.bodyMeasurementUnit ?? legacyDefaults?.bodyMeasurementUnit ?? current.bodyMeasurementUnit ?? currentDefaults.bodyMeasurementUnit,
    unitSystem: weightUnit === "lb" ? "imperial" as const : "metric" as const,
  };
}
