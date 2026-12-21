import {
  toMetricLength,
  toMetricWeight,
  type BodyMeasurementUnit,
  type WeightUnit,
} from "@workspace/body-composition";

export type ProfileForm = {
  name: string;
  dob: string;
  height: string;
  sex: string;
  weightUnit: WeightUnit;
  distanceUnit: "km" | "mi";
  bodyMeasurementUnit: BodyMeasurementUnit;
  timezone: string;
  weightGoal: string;
  dailyCalorieGoal: string;
  proteinGoal: string;
  carbsGoal: string;
  fatGoal: string;
  defaultSets: string;
  defaultReps: string;
  defaultRestSeconds: string;
};

type ProfileSnapshot = {
  dateOfBirth?: string | null;
  dailyCalorieGoal?: number | null;
  proteinGoal?: number | null;
  carbsGoal?: number | null;
  fatGoal?: number | null;
};

export function buildProfileUpdateData(
  form: ProfileForm,
  profile: ProfileSnapshot | undefined,
  age: number | null,
) {
  return {
    name: form.name,
    ...(form.dob ? { dateOfBirth: form.dob, age: age ?? undefined } : profile?.dateOfBirth ? { dateOfBirth: null } : {}),
    ...(form.height ? { heightCm: toMetricLength(Number(form.height), form.bodyMeasurementUnit) } : {}),
    biologicalSex: form.sex === "none" ? null : form.sex as "male" | "female",
    weightUnit: form.weightUnit,
    distanceUnit: form.distanceUnit,
    bodyMeasurementUnit: form.bodyMeasurementUnit,
    timezone: form.timezone || "UTC",
    ...(form.weightGoal ? { weightGoal: toMetricWeight(Number(form.weightGoal), form.weightUnit) } : {}),
    dailyCalorieGoal: Number(form.dailyCalorieGoal) || profile?.dailyCalorieGoal || 2000,
    proteinGoal: Number(form.proteinGoal) || profile?.proteinGoal || 150,
    carbsGoal: Number(form.carbsGoal) || profile?.carbsGoal || 200,
    fatGoal: Number(form.fatGoal) || profile?.fatGoal || 65,
    defaultSets: Math.max(1, Math.min(20, Number(form.defaultSets) || 3)),
    defaultReps: Math.max(1, Math.min(100, Number(form.defaultReps) || 10)),
    defaultRestSeconds: Math.max(15, Math.min(900, Number(form.defaultRestSeconds) || 90)),
  };
}
