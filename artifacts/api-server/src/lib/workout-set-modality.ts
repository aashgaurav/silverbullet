import { normalizeExerciseModality, type ExerciseModality, type WorkoutSet } from "../routes/types";

export function resolveWorkoutSetModality(
  set: Pick<WorkoutSet, "modality" | "reps" | "durationSeconds">,
  exercise?: { modality: ExerciseModality; category: string },
): ExerciseModality {
  const exerciseModality = exercise
    ? exercise.category.toLowerCase() === "cardio" && exercise.modality === "strength"
      ? "cardio"
      : exercise.modality
    : undefined;

  if (set.modality) {
    const modality = normalizeExerciseModality(set.modality);
    if (modality === "strength" && exerciseModality === "cardio") return "cardio";
    return modality;
  }

  if (exerciseModality === "timed" && set.reps != null && set.durationSeconds == null) {
    return "strength";
  }

  return exerciseModality ?? "strength";
}
