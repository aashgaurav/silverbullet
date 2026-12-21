import { and, eq, inArray, isNull, or } from "drizzle-orm";
import { db, exercisesTable, workoutsTable } from "@workspace/db";
import { normalizeExerciseModality, type WorkoutSet } from "../routes/types";
import { resolveWorkoutSetModality } from "./workout-set-modality";

export interface ExerciseProgressWorkout {
  workoutId: number;
  date: string;
  bestWeightKg: number;
}

export interface ExerciseProgress {
  exerciseId: number;
  exerciseName: string;
  workouts: ExerciseProgressWorkout[];
}

export async function getExerciseProgressForUser(userId: string): Promise<ExerciseProgress[]> {
  const workoutRows = await db.select({
    id: workoutsTable.id,
    date: workoutsTable.date,
    sets: workoutsTable.sets,
  }).from(workoutsTable).where(eq(workoutsTable.userId, userId));

  const exerciseIds = [...new Set(workoutRows.flatMap(({ sets }) => (
    (sets as WorkoutSet[] | null) ?? []
  ).map((set) => set.exerciseId).filter((id) => Number.isInteger(id) && id > 0)))];
  if (!exerciseIds.length) return [];

  const exerciseRows = await db.select({
    id: exercisesTable.id,
    name: exercisesTable.name,
    category: exercisesTable.category,
    modality: exercisesTable.modality,
  }).from(exercisesTable).where(and(
    inArray(exercisesTable.id, exerciseIds),
    or(isNull(exercisesTable.userId), eq(exercisesTable.userId, userId)),
  ));

  const eligibleExercises = new Map(exerciseRows.flatMap((exercise) => {
    const modality = normalizeExerciseModality(exercise.modality);
    if (modality !== "strength" || exercise.category.toLowerCase() === "cardio") return [];
    return [[exercise.id, {
      name: exercise.name,
      category: exercise.category,
      modality,
    }] as const];
  }));

  const histories = new Map<number, Map<number, ExerciseProgressWorkout>>();
  for (const workout of workoutRows) {
    const sets = (workout.sets as WorkoutSet[] | null) ?? [];
    for (const set of sets) {
      const exercise = eligibleExercises.get(set.exerciseId);
      if (!exercise
        || !set.completed
        || set.weight == null
        || !Number.isFinite(set.weight)
        || set.weight <= 0
        || (set.reps ?? 0) <= 0
        || resolveWorkoutSetModality(set, exercise) !== "strength") continue;

      const exerciseHistory = histories.get(set.exerciseId) ?? new Map<number, ExerciseProgressWorkout>();
      const existing = exerciseHistory.get(workout.id);
      if (!existing || set.weight > existing.bestWeightKg) {
        exerciseHistory.set(workout.id, {
          workoutId: workout.id,
          date: workout.date,
          bestWeightKg: set.weight,
        });
      }
      histories.set(set.exerciseId, exerciseHistory);
    }
  }

  return [...histories.entries()]
    .map(([exerciseId, exerciseWorkouts]) => ({
      exerciseId,
      exerciseName: eligibleExercises.get(exerciseId)!.name,
      workouts: [...exerciseWorkouts.values()].sort((a, b) => a.date.localeCompare(b.date) || a.workoutId - b.workoutId),
    }))
    .sort((a, b) => a.exerciseName.localeCompare(b.exerciseName) || a.exerciseId - b.exerciseId);
}
