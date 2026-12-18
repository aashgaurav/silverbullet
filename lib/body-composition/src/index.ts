export type BiologicalSex = "male" | "female";
export type UnitSystem = "metric" | "imperial";

export type BodyCompositionInput = {
  biologicalSex?: BiologicalSex | null;
  unitSystem?: UnitSystem;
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

const CM_PER_INCH = 2.54;
const KG_PER_POUND = 0.45359237;

export function toMetricLength(value: number, unitSystem: UnitSystem = "metric"): number {
  return unitSystem === "imperial" ? value * CM_PER_INCH : value;
}

export function fromMetricLength(value: number, unitSystem: UnitSystem = "metric"): number {
  return unitSystem === "imperial" ? value / CM_PER_INCH : value;
}

export function toMetricWeight(value: number, unitSystem: UnitSystem = "metric"): number {
  return unitSystem === "imperial" ? value * KG_PER_POUND : value;
}

export function fromMetricWeight(value: number, unitSystem: UnitSystem = "metric"): number {
  return unitSystem === "imperial" ? value / KG_PER_POUND : value;
}

function asMetric(input: BodyCompositionInput) {
  const imperial = input.unitSystem === "imperial";
  return {
    heightCm: input.height == null ? null : (imperial ? input.height * CM_PER_INCH : input.height),
    weightKg: input.weight == null ? null : (imperial ? input.weight * KG_PER_POUND : input.weight),
    neckCm: input.neck == null ? null : (imperial ? input.neck * CM_PER_INCH : input.neck),
    waistCm: input.waist == null ? null : (imperial ? input.waist * CM_PER_INCH : input.waist),
    hipsCm: input.hips == null ? null : (imperial ? input.hips * CM_PER_INCH : input.hips),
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
