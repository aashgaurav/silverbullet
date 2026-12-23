import type { Exercise, GymProfile } from "./generated/api.schemas";

type ExerciseEquipment = Pick<Exercise, "equipment" | "primaryEquipment">;
type GymEquipment = Pick<GymProfile, "equipmentItems">;

const normalizeEquipment = (value: string) =>
  value
    .trim()
    .toLocaleLowerCase()
    .replace(/[_-]+/g, " ")
    .replace(/[^\p{L}\p{N}+/\s]/gu, " ")
    .replace(/\s+/g, " ");

/**
 * Keeps exercises with no equipment metadata visible, and otherwise matches
 * either the inventory category or a user-defined equipment label.
 */
export function matchesGymEquipment(
  exercise: ExerciseEquipment,
  gymProfile?: GymEquipment | null,
): boolean {
  if (!gymProfile) return true;

  const exerciseEquipment = [exercise.equipment, exercise.primaryEquipment]
    .filter((value): value is string => typeof value === "string" && value.trim().length > 0)
    .map(normalizeEquipment);

  if (exerciseEquipment.length === 0) return true;

  const availableEquipment = new Set(
    gymProfile.equipmentItems.flatMap((item) => [
      normalizeEquipment(item.equipmentType),
      normalizeEquipment(item.label),
    ]),
  );

  return exerciseEquipment.some((value) => availableEquipment.has(value));
}
