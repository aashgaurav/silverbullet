export interface RoutineExercise {
  exerciseId: number;
  exerciseName: string;
  sets: number;
  reps?: string | null;
  weight?: number | null;
  restSeconds?: number | null;
  notes?: string | null;
  order: number;
}

export interface WorkoutSet {
  exerciseId: number;
  exerciseName: string;
  setNumber: number;
  reps: number;
  weight?: number | null;
  rpe?: number | null;
  completed: boolean;
}
