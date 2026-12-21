export type BiologicalSex = "male" | "female";
export type UnitSystem = "metric" | "imperial";
export type WeightUnit = "kg" | "lb";
export type DistanceUnit = "km" | "mi";
export type BodyMeasurementUnit = "cm" | "in";

export type UnitPreferenceSource = {
  unitSystem?: UnitSystem | null;
  weightUnit?: WeightUnit | null;
  distanceUnit?: DistanceUnit | null;
  bodyMeasurementUnit?: BodyMeasurementUnit | null;
};

export function getWeightUnit(source?: UnitPreferenceSource | null): WeightUnit {
  return source?.weightUnit ?? (source?.unitSystem === "imperial" ? "lb" : "kg");
}

export function getDistanceUnit(source?: UnitPreferenceSource | null): DistanceUnit {
  return source?.distanceUnit ?? (source?.unitSystem === "imperial" ? "mi" : "km");
}

export function getBodyMeasurementUnit(source?: UnitPreferenceSource | null): BodyMeasurementUnit {
  return source?.bodyMeasurementUnit ?? (source?.unitSystem === "imperial" ? "in" : "cm");
}

export type BodyCompositionInput = {
  biologicalSex?: BiologicalSex | null;
  unitSystem?: UnitSystem;
  weightUnit?: WeightUnit;
  bodyMeasurementUnit?: BodyMeasurementUnit;
  height?: number | null;
  weight?: number | null;
  neck?: number | null;
  waist?: number | null;
  hips?: number | null;
  bodyFat?: number | null;
};

export type BodyComposition = {
  bmi: number | null;
  bmiCategory: string | null;
  bodyFatPercent: number | null;
  bodyFatCategory: string | null;
  leanMass: number | null;
  fatMass: number | null;
  waistToHeightRatio: number | null;
};

export type PlateInventoryItem = {
  quantity: number;
  weightKg: number | null;
};

export type PlateLoadResult =
  | { status: "invalid"; reason: "invalid-load" | "target-below-bar" }
  | { status: "unreachable"; targetPerSideKg: number }
  | {
      status: "reachable";
      targetPerSideKg: number;
      plates: Array<{ weightKg: number; countPerSide: number }>;
    };

const CM_PER_INCH = 2.54;
const KG_PER_POUND = 0.45359237;
const KM_PER_MILE = 1.609344;
const PLATE_WEIGHT_GRAMS_PER_KG = 1000;
const MAX_CALCULATOR_LOAD_KG = 1000;

export function toMetricLength(value: number, unit: UnitSystem | BodyMeasurementUnit = "metric"): number {
  return unit === "imperial" || unit === "in" ? value * CM_PER_INCH : value;
}

export function fromMetricLength(value: number, unit: UnitSystem | BodyMeasurementUnit = "metric"): number {
  return unit === "imperial" || unit === "in" ? value / CM_PER_INCH : value;
}

export function toMetricWeight(value: number, unit: UnitSystem | WeightUnit = "metric"): number {
  return unit === "imperial" || unit === "lb" ? value * KG_PER_POUND : value;
}

export function fromMetricWeight(value: number, unit: UnitSystem | WeightUnit = "metric"): number {
  return unit === "imperial" || unit === "lb" ? value / KG_PER_POUND : value;
}

export function getEditableEquipmentWeight(
  weightKg: number | null,
  unit: UnitSystem | WeightUnit,
): string {
  if (weightKg == null) return "";
  const precision = unit === "imperial" || unit === "lb" ? 1 : 3;
  return String(Number(fromMetricWeight(weightKg, unit).toFixed(precision)));
}

export function toStoredEquipmentWeight(
  value: string,
  unit: UnitSystem | WeightUnit,
  originalWeightKg: number | null = null,
): number | null {
  if (value.trim() === "") return null;

  const enteredWeight = Number(value);
  const precision = unit === "imperial" || unit === "lb" ? 1 : 3;
  if (
    originalWeightKg != null &&
    Number.isFinite(originalWeightKg) &&
    enteredWeight === Number(fromMetricWeight(originalWeightKg, unit).toFixed(precision))
  ) {
    return originalWeightKg;
  }

  return toMetricWeight(enteredWeight, unit);
}

export function formatWeight(
  weightKg: number,
  unit: WeightUnit,
  maximumFractionDigits = 1,
  locale?: string,
): string {
  return `${fromMetricWeight(weightKg, unit).toLocaleString(locale, { maximumFractionDigits })} ${unit}`;
}

export function toMetricDistance(value: number, unit: DistanceUnit = "km"): number {
  return unit === "mi" ? value * KM_PER_MILE : value;
}

export function fromMetricDistance(value: number, unit: DistanceUnit = "km"): number {
  return unit === "mi" ? value / KM_PER_MILE : value;
}

/**
 * Finds an exact balanced plate combination from the saved physical plate
 * counts. Duplicate entries of the same weight are pooled before pairing.
 */
export function calculatePlateLoad(
  barWeightKg: number,
  targetLoadKg: number,
  inventory: PlateInventoryItem[],
): PlateLoadResult {
  if (
    !Number.isFinite(barWeightKg) ||
    !Number.isFinite(targetLoadKg) ||
    barWeightKg <= 0 ||
    targetLoadKg <= 0 ||
    barWeightKg > MAX_CALCULATOR_LOAD_KG ||
    targetLoadKg > MAX_CALCULATOR_LOAD_KG
  ) {
    return { status: "invalid", reason: "invalid-load" };
  }
  if (targetLoadKg < barWeightKg) {
    return { status: "invalid", reason: "target-below-bar" };
  }

  const targetPerSideGrams = Math.round(
    ((targetLoadKg - barWeightKg) / 2) * PLATE_WEIGHT_GRAMS_PER_KG,
  );
  const targetPerSideKg = targetPerSideGrams / PLATE_WEIGHT_GRAMS_PER_KG;
  if (targetPerSideGrams === 0) {
    return { status: "reachable", targetPerSideKg, plates: [] };
  }

  const availableByWeight = new Map<number, number>();
  for (const item of inventory) {
    if (
      !Number.isFinite(item.quantity) ||
      !Number.isInteger(item.quantity) ||
      item.quantity <= 0 ||
      item.weightKg == null ||
      !Number.isFinite(item.weightKg) ||
      item.weightKg <= 0
    ) continue;

    const weightGrams = Math.round(item.weightKg * PLATE_WEIGHT_GRAMS_PER_KG);
    if (weightGrams <= 0 || weightGrams > targetPerSideGrams) continue;
    availableByWeight.set(
      weightGrams,
      (availableByWeight.get(weightGrams) ?? 0) + item.quantity,
    );
  }

  const groups = [...availableByWeight.entries()]
    .map(([weightGrams, totalCount]) => ({
      weightGrams,
      countPerSide: Math.floor(totalCount / 2),
    }))
    .filter((group) => group.countPerSide > 0)
    .sort((a, b) => b.weightGrams - a.weightGrams);

  // Bounded subset-sum: binary-split each available plate count so each
  // quantity is considered once while preserving a compact predecessor map.
  const predecessors = new Map<number, { previous: number; chunk: number }>();
  const chunks: Array<{ weightGrams: number; count: number }> = [];
  const reachable = new Set<number>([0]);
  for (const group of groups) {
    let targetFound = false;
    let remaining = group.countPerSide;
    let chunkSize = 1;
    while (remaining > 0) {
      const count = Math.min(chunkSize, remaining);
      const chunkIndex = chunks.push({
        weightGrams: group.weightGrams,
        count,
      }) - 1;
      const chunkWeight = group.weightGrams * count;
      for (const previous of [...reachable]) {
        const next = previous + chunkWeight;
        if (next <= targetPerSideGrams && !reachable.has(next)) {
          reachable.add(next);
          predecessors.set(next, { previous, chunk: chunkIndex });
          if (next === targetPerSideGrams) {
            targetFound = true;
            break;
          }
        }
      }
      if (targetFound) break;
      remaining -= count;
      chunkSize *= 2;
    }
    if (targetFound) break;
  }

  if (!reachable.has(targetPerSideGrams)) {
    return { status: "unreachable", targetPerSideKg };
  }

  const counts = new Map<number, number>();
  let current = targetPerSideGrams;
  while (current > 0) {
    const predecessor = predecessors.get(current);
    if (!predecessor) {
      return { status: "unreachable", targetPerSideKg };
    }
    const chunk = chunks[predecessor.chunk];
    counts.set(chunk.weightGrams, (counts.get(chunk.weightGrams) ?? 0) + chunk.count);
    current = predecessor.previous;
  }

  return {
    status: "reachable",
    targetPerSideKg,
    plates: [...counts.entries()]
      .sort(([weightA], [weightB]) => weightB - weightA)
      .map(([weightGrams, countPerSide]) => ({
        weightKg: weightGrams / PLATE_WEIGHT_GRAMS_PER_KG,
        countPerSide,
      })),
  };
}

function asMetric(input: BodyCompositionInput) {
  const lengthUnit = input.bodyMeasurementUnit ?? input.unitSystem ?? "metric";
  const weightUnit = input.weightUnit ?? input.unitSystem ?? "metric";
  return {
    heightCm: input.height == null ? null : toMetricLength(input.height, lengthUnit),
    weightKg: input.weight == null ? null : toMetricWeight(input.weight, weightUnit),
    neckCm: input.neck == null ? null : toMetricLength(input.neck, lengthUnit),
    waistCm: input.waist == null ? null : toMetricLength(input.waist, lengthUnit),
    hipsCm: input.hips == null ? null : toMetricLength(input.hips, lengthUnit),
  };
}

export function calculateNavyBodyFat(input: BodyCompositionInput): number | null {
  const { heightCm, neckCm, waistCm, hipsCm } = asMetric(input);
  if (!input.biologicalSex || !heightCm || !neckCm || !waistCm) return null;
  if (heightCm <= 0 || neckCm <= 0 || waistCm <= neckCm) return null;
  if (input.biologicalSex === "female" && (!hipsCm || hipsCm <= 0)) return null;

  const denominator = input.biologicalSex === "male"
    ? 1.0324 - 0.19077 * Math.log10(waistCm - neckCm) + 0.15456 * Math.log10(heightCm)
    : 1.29579 - 0.35004 * Math.log10(waistCm + (hipsCm ?? 0) - neckCm) + 0.221 * Math.log10(heightCm);

  if (!Number.isFinite(denominator) || denominator <= 0) return null;
  const estimate = 495 / denominator - 450;
  if (!Number.isFinite(estimate)) return null;
  return Math.round(Math.min(75, Math.max(0, estimate)) * 10) / 10;
}

export function getBmiCategory(bmi: number): string {
  if (bmi < 18.5) return "Underweight";
  if (bmi < 25) return "Normal";
  if (bmi < 30) return "Overweight";
  return "Obesity";
}

export function getBodyFatCategory(
  bodyFatPercent: number,
  biologicalSex?: BiologicalSex | null,
): string {
  if (!biologicalSex) return "Estimate";
  if (biologicalSex === "male") {
    if (bodyFatPercent <= 5) return "Essential";
    if (bodyFatPercent <= 13) return "Athletic";
    if (bodyFatPercent <= 17) return "Fitness";
    if (bodyFatPercent <= 24) return "Average";
    return "High";
  }
  if (bodyFatPercent <= 13) return "Essential";
  if (bodyFatPercent <= 20) return "Athletic";
  if (bodyFatPercent <= 24) return "Fitness";
  if (bodyFatPercent <= 31) return "Average";
  return "High";
}

export function calculateBodyComposition(input: BodyCompositionInput): BodyComposition {
  const { heightCm, weightKg, waistCm } = asMetric(input);
  const bmi = heightCm && weightKg && heightCm > 0 && weightKg > 0
    ? Math.round((weightKg / ((heightCm / 100) ** 2)) * 10) / 10
    : null;
  const bodyFatPercent = input.bodyFat ?? calculateNavyBodyFat(input);
  const fatMass = weightKg != null && bodyFatPercent != null
    ? Math.round((weightKg * bodyFatPercent / 100) * 10) / 10
    : null;
  const leanMass = weightKg != null && fatMass != null
    ? Math.round((weightKg - fatMass) * 10) / 10
    : null;

  return {
    bmi,
    bmiCategory: bmi == null ? null : getBmiCategory(bmi),
    bodyFatPercent,
    bodyFatCategory: bodyFatPercent == null ? null : getBodyFatCategory(bodyFatPercent, input.biologicalSex),
    leanMass,
    fatMass,
    waistToHeightRatio: waistCm != null && heightCm != null && heightCm > 0
      ? Math.round((waistCm / heightCm) * 100) / 100
      : null,
  };
}

export function calculateAge(dateOfBirth: string, today = new Date()): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateOfBirth);
  if (!match) return null;
  const [, yearText, monthText, dayText] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const dob = new Date(Date.UTC(year, month - 1, day));
  if (
    dob.getUTCFullYear() !== year ||
    dob.getUTCMonth() + 1 !== month ||
    dob.getUTCDate() !== day ||
    dob > today
  ) return null;

  let age = today.getUTCFullYear() - year;
  if (
    today.getUTCMonth() + 1 < month ||
    (today.getUTCMonth() + 1 === month && today.getUTCDate() < day)
  ) age -= 1;
  return age >= 0 ? age : null;
}

export function getProfileAgeDisplay(
  profile: { age?: number | null; dateOfBirth?: string | null } | null | undefined,
  dateOfBirth = profile?.dateOfBirth,
  today = new Date(),
  missingDatePrompt = "Add your date of birth",
): { age: number | null; label: string } {
  const age = dateOfBirth ? calculateAge(dateOfBirth, today) : null;
  return {
    age,
    label: age == null ? missingDatePrompt : `${age} years old`,
  };
}
