export type ExerciseSearchRecord = {
  name?: string | null;
  muscleGroup?: string | null;
  targetMuscleGroup?: string | null;
  category?: string | null;
  primaryExerciseClassification?: string | null;
  difficultyLevel?: string | null;
  modality?: string | null;
  equipment?: string | null;
  primaryEquipment?: string | null;
  secondaryMuscles?: string[] | null;
};

export function matchesExerciseSearch(
  exercise: ExerciseSearchRecord,
  search: string,
): boolean {
  const query = search.trim().toLocaleLowerCase();
  if (!query) return true;

  const searchableValues = [
    exercise.name,
    exercise.muscleGroup,
    exercise.targetMuscleGroup,
    exercise.category,
    exercise.primaryExerciseClassification,
    exercise.difficultyLevel,
    exercise.modality,
    exercise.equipment,
    exercise.primaryEquipment,
    ...(exercise.secondaryMuscles ?? []),
  ];

  return searchableValues.some((value) =>
    value?.toLocaleLowerCase().includes(query),
  );
}
