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
  | "timed";

const exerciseModalities = new Set<ExerciseModality>([
  "strength", "power", "cardio", "hypertrophy", "yoga", "stretching", "hiit", "timed",
]);
const workoutSetupModalities = new Set(["amrap", "emom", "ladders", "for-time"]);

export function normalizeExerciseModality(value: unknown): ExerciseModality {
  if (value == null) return "strength";
  if (typeof value === "string" && exerciseModalities.has(value as ExerciseModality)) {
    return value as ExerciseModality;
  }
  if (typeof value === "string" && workoutSetupModalities.has(value)) return "timed";
  throw new Error(`Unsupported stored exercise modality: ${String(value)}`);
}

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
  setupSegmentId?: string;
  prTypes?: Array<"top_set_weight" | "exercise_volume">;
}

export type WorkoutSetupType = "strength" | "emom" | "amrap" | "ladders" | "for-time";
export interface WorkoutSetupExercise {
  exerciseId: number;
  exerciseName: string;
  intervalCount?: number;
  repsTarget?: number;
}
export interface WorkoutSetupResult {
  kind: "interval" | "round" | "rung" | "attempt";
  index: number;
  exerciseId?: number;
  reps?: number;
  elapsedSeconds?: number;
  completed?: boolean;
}
export interface WorkoutSetup {
  type: WorkoutSetupType;
  amrapMode?: "reps" | "rounds";
  intervalSeconds?: number;
  ladderDirection?: "ascending" | "descending" | "both";
  ladderStartReps?: number;
  ladderIncrement?: number;
  ladderStopAt?: number;
  timeCapSeconds?: number;
  restSeconds?: number;
  restBetweenRounds?: boolean;
  exercises?: WorkoutSetupExercise[];
  results?: WorkoutSetupResult[];
}

export interface WorkoutSetupSegment {
  id: string;
  setup: WorkoutSetup;
}
