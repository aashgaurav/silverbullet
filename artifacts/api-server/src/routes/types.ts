export interface RoutineExercise {
  exerciseId: number;
  exerciseName: string;
  sets: number;
  reps?: string | null;
  weight?: number | null;
  restSeconds?: number | null;
  durationSeconds?: number | null;
  distanceKm?: number | null;
  notes?: string | null;
  order: number;
}

export type ExerciseModality =
  | "strength"
  | "power"
  | "cardio"
  | "hypertrophy"
  | "yoga"
  | "stretching"
  | "hiit"
  | "amrap"
  | "emom"
  | "ladders"
  | "for-time"
  | "timed";

export interface WorkoutSet {
  exerciseId: number;
  exerciseName?: string | null;
  setNumber: number;
  reps?: number | null;
  weight?: number | null;
  rpe?: number | null;
  completed: boolean;
  modality?: ExerciseModality;
  durationSeconds?: number | null;
  distanceKm?: number | null;
}
