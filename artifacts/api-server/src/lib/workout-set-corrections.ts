import type { WorkoutSet } from "../routes/types";

export const WORKOUT_SET_EDIT_WINDOW_MS = 48 * 60 * 60 * 1000;
const MAX_SETS_PER_EXERCISE = 100;
const MAX_REPS_PER_SET = 10_000;

export function isWorkoutSetEditable(createdAt: Date, now = new Date()): boolean {
  const age = now.getTime() - createdAt.getTime();
  return age >= 0 && age < WORKOUT_SET_EDIT_WINDOW_MS;
}

export type WorkoutSetCorrection = {
  exerciseId: number;
  setNumber: number;
  reps?: number;
  completed: boolean;
};

export type WorkoutSetCorrectionResult =
  | { sets: WorkoutSet[]; error: null }
  | { sets: null; error: string };

/**
 * Applies only reps and set-count corrections. Existing set attributes come from
 * the stored workout; added sets inherit the last stored set for that exercise.
 */
export function correctWorkoutSets(
  existingSets: WorkoutSet[],
  requestedSets: WorkoutSetCorrection[],
): WorkoutSetCorrectionResult {
  if (requestedSets.length === 0) {
    return { sets: null, error: "A workout must retain at least one logged set" };
  }

  const existingByExercise = new Map<number, Map<number, WorkoutSet>>();
  for (const set of existingSets) {
    const exerciseSets = existingByExercise.get(set.exerciseId) ?? new Map<number, WorkoutSet>();
    if (exerciseSets.has(set.setNumber)) {
      return { sets: null, error: "Workout contains duplicate set numbers" };
    }
    exerciseSets.set(set.setNumber, set);
    existingByExercise.set(set.exerciseId, exerciseSets);
  }

  const requestedByExercise = new Map<number, Map<number, WorkoutSetCorrection>>();
  for (const set of requestedSets) {
    if (!existingByExercise.has(set.exerciseId)) {
      return { sets: null, error: "Exercise selection cannot be changed" };
    }
    if (!Number.isInteger(set.setNumber) || set.setNumber < 1) {
      return { sets: null, error: "Set numbers must start at one" };
    }
    if (set.reps !== undefined && (!Number.isInteger(set.reps) || set.reps < 0 || set.reps > MAX_REPS_PER_SET)) {
      return { sets: null, error: `Reps must be between 0 and ${MAX_REPS_PER_SET}` };
    }

    const exerciseSets = requestedByExercise.get(set.exerciseId) ?? new Map<number, WorkoutSetCorrection>();
    if (exerciseSets.has(set.setNumber)) {
      return { sets: null, error: "Set numbers must be unique for each exercise" };
    }
    exerciseSets.set(set.setNumber, set);
    requestedByExercise.set(set.exerciseId, exerciseSets);
  }

  if (requestedByExercise.size !== existingByExercise.size) {
    return { sets: null, error: "Exercise selection cannot be changed" };
  }

  const correctionsByKey = new Map<string, WorkoutSetCorrection>();
  const additionsByExercise = new Map<number, WorkoutSet[]>();
  for (const [exerciseId, originalSets] of existingByExercise) {
    const proposedSets = requestedByExercise.get(exerciseId);
    if (!proposedSets || proposedSets.size === 0 || proposedSets.size > MAX_SETS_PER_EXERCISE) {
      return { sets: null, error: `Each exercise must have between 1 and ${MAX_SETS_PER_EXERCISE} sets` };
    }

    const setNumbers = [...proposedSets.keys()].sort((a, b) => a - b);
    if (setNumbers.some((setNumber, index) => setNumber !== index + 1)) {
      return { sets: null, error: "Set numbers must be consecutive for each exercise" };
    }

    const maxExistingSetNumber = Math.max(...originalSets.keys());
    const template = originalSets.get(maxExistingSetNumber)!;
    for (const setNumber of setNumbers) {
      const request = proposedSets.get(setNumber)!;
      const original = originalSets.get(setNumber);
      if (original) {
        correctionsByKey.set(`${exerciseId}:${setNumber}`, request);
      } else {
        if (setNumber <= maxExistingSetNumber) {
          return { sets: null, error: "Only sets at the end of an exercise can be added" };
        }
        const additions = additionsByExercise.get(exerciseId) ?? [];
        additions.push({
          ...template,
          setNumber,
          reps: request.reps ?? template.reps,
        });
        additionsByExercise.set(exerciseId, additions);
      }
    }
  }

  const lastIndexByExercise = new Map<number, number>();
  existingSets.forEach((set, index) => lastIndexByExercise.set(set.exerciseId, index));
  const corrected: WorkoutSet[] = [];
  existingSets.forEach((original, index) => {
    const request = correctionsByKey.get(`${original.exerciseId}:${original.setNumber}`);
    if (request) {
      corrected.push({ ...original, reps: request.reps ?? original.reps });
    }
    if (lastIndexByExercise.get(original.exerciseId) === index) {
      corrected.push(...(additionsByExercise.get(original.exerciseId) ?? []));
    }
  });

  return { sets: corrected, error: null };
}
