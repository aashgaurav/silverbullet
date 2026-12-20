import type { ExerciseModality, WorkoutSet } from "../routes/types";

export const RETURN_AFTER_BREAK_DAYS = 28;
export const WEEKLY_WORKOUT_MILESTONES = [3, 5] as const;
export const LIFETIME_WORKOUT_MILESTONES = [10, 25, 50, 100] as const;

export const VOLUME_REFERENCES = [
  { name: "semi-truck", weightKg: 36_000 },
  { name: "whale", weightKg: 30_000 },
  { name: "elephant", weightKg: 780 },
  { name: "gorilla", weightKg: 180 },
  { name: "full beer keg", weightKg: 60 },
] as const;

type PersonalRecordType = "top_set_weight" | "exercise_volume";
type WorkoutHistory = { date: string; sets: WorkoutSet[] };

export interface WorkoutCompletionCelebration {
  type: "return" | "weekly" | "lifetime" | "volume" | "general";
  message: string;
  volumeEquivalent?: { reference: string; count: number; weightKg: number };
}

export interface NewExercisePersonalRecord {
  exerciseId: number;
  exerciseName: string;
  records: PersonalRecordType[];
  maxSetWeight: number;
  workoutVolume: number;
}

export interface WorkoutCompletionResult {
  sets: WorkoutSet[];
  celebration: WorkoutCompletionCelebration;
  personalRecords: NewExercisePersonalRecord[];
  bests: Array<{ exerciseId: number; maxSetWeight: number; maxWorkoutVolume: number }>;
}

export interface PriorPersonalRecord {
  exerciseId: number;
  maxSetWeight: number;
  maxWorkoutVolume: number;
}

const WEIGHTED_MODALITIES = new Set<ExerciseModality>(["strength", "power", "hypertrophy", "ladders"]);

function mondayForDate(date: string): string {
  const day = new Date(`${date}T00:00:00.000Z`);
  const dayOfWeek = day.getUTCDay();
  day.setUTCDate(day.getUTCDate() - ((dayOfWeek + 6) % 7));
  return day.toISOString().slice(0, 10);
}

function dayDifference(later: string, earlier: string): number {
  const laterTime = Date.parse(`${later}T00:00:00.000Z`);
  const earlierTime = Date.parse(`${earlier}T00:00:00.000Z`);
  return Math.floor((laterTime - earlierTime) / 86_400_000);
}

function isWeightedSet(set: WorkoutSet): boolean {
  return set.completed
    && set.weight != null
    && set.weight > 0
    && (set.reps ?? 0) > 0
    && WEIGHTED_MODALITIES.has(set.modality ?? "strength");
}

function getVolumeEquivalent(volumeKg: number): WorkoutCompletionCelebration["volumeEquivalent"] {
  if (volumeKg <= 0) return undefined;
  const reference = VOLUME_REFERENCES.find((item) => volumeKg >= item.weightKg)
    ?? VOLUME_REFERENCES[VOLUME_REFERENCES.length - 1];
  const count = Math.max(0.1, Math.round((volumeKg / reference.weightKg) * 10) / 10);
  return { reference: reference.name, count, weightKg: reference.weightKg };
}

function formatCount(count: number): string {
  return Number.isInteger(count) ? String(count) : String(count).replace(/\.0$/, "");
}

function getCelebration(
  date: string,
  priorWorkouts: WorkoutHistory[],
  workoutVolume: number,
): WorkoutCompletionCelebration {
  const previousWorkoutDates = priorWorkouts.map((workout) => workout.date).filter((priorDate) => priorDate < date);
  const latestPreviousDate = previousWorkoutDates.sort().at(-1);
  if (latestPreviousDate && dayDifference(date, latestPreviousDate) >= RETURN_AFTER_BREAK_DAYS) {
    return { type: "return", message: "Welcome back! You’re building momentum again." };
  }

  const thisWeek = mondayForDate(date);
  const weeklyCount = priorWorkouts.filter((workout) => mondayForDate(workout.date) === thisWeek).length + 1;
  if (WEEKLY_WORKOUT_MILESTONES.includes(weeklyCount as 3 | 5)) {
    return { type: "weekly", message: `That’s ${weeklyCount} workouts this week. Great consistency!` };
  }

  const lifetimeCount = priorWorkouts.length + 1;
  if (LIFETIME_WORKOUT_MILESTONES.includes(lifetimeCount as 10 | 25 | 50 | 100)) {
    return { type: "lifetime", message: `${lifetimeCount} workouts completed. What a milestone!` };
  }

  if (workoutVolume > 0) {
    const equivalent = getVolumeEquivalent(workoutVolume)!;
    return {
      type: "volume",
      message: `You lifted ${workoutVolume.toLocaleString()} kg today — about ${formatCount(equivalent.count)} ${equivalent.reference}${equivalent.count === 1 ? "" : "s"}.`,
      volumeEquivalent: equivalent,
    };
  }
  return { type: "general", message: "Workout complete. Great work showing up!" };
}

/**
 * Compares the just-completed session against saved history. Legacy workouts
 * are intentionally scanned so the first record-table write doesn't reset a
 * returning user's all-time bests.
 */
export function calculateWorkoutCompletion(
  date: string,
  priorWorkouts: WorkoutHistory[],
  currentSets: WorkoutSet[],
  persistedBests: PriorPersonalRecord[] = [],
): WorkoutCompletionResult {
  const priorBests = new Map<number, { maxSetWeight: number; maxWorkoutVolume: number }>();
  for (const record of persistedBests) {
    priorBests.set(record.exerciseId, {
      maxSetWeight: record.maxSetWeight,
      maxWorkoutVolume: record.maxWorkoutVolume,
    });
  }
  for (const workout of priorWorkouts) {
    const workoutTotals = new Map<number, { weight: number; volume: number }>();
    for (const set of workout.sets) {
      if (!isWeightedSet(set)) continue;
      const total = workoutTotals.get(set.exerciseId) ?? { weight: 0, volume: 0 };
      total.weight = Math.max(total.weight, set.weight ?? 0);
      total.volume += (set.weight ?? 0) * (set.reps ?? 0);
      workoutTotals.set(set.exerciseId, total);
    }
    for (const [exerciseId, current] of workoutTotals) {
      const best = priorBests.get(exerciseId) ?? { maxSetWeight: 0, maxWorkoutVolume: 0 };
      best.maxSetWeight = Math.max(best.maxSetWeight, current.weight);
      best.maxWorkoutVolume = Math.max(best.maxWorkoutVolume, current.volume);
      priorBests.set(exerciseId, best);
    }
  }

  const currentTotals = new Map<number, {
    maxSetWeight: number;
    workoutVolume: number;
    topWeightIndex: number;
    bestEffortIndex: number;
    bestEffortVolume: number;
    exerciseName: string;
  }>();
  let totalWorkoutVolume = 0;
  currentSets.forEach((set, index) => {
    if (!isWeightedSet(set)) return;
    const contribution = (set.weight ?? 0) * (set.reps ?? 0);
    totalWorkoutVolume += contribution;
    const total = currentTotals.get(set.exerciseId) ?? {
      maxSetWeight: 0,
      workoutVolume: 0,
      topWeightIndex: index,
      bestEffortIndex: index,
      bestEffortVolume: 0,
      exerciseName: set.exerciseName || `Exercise ${set.exerciseId}`,
    };
    if ((set.weight ?? 0) > total.maxSetWeight) {
      total.maxSetWeight = set.weight ?? 0;
      total.topWeightIndex = index;
    }
    total.workoutVolume += contribution;
    if (contribution > total.bestEffortVolume) {
      total.bestEffortVolume = contribution;
      total.bestEffortIndex = index;
    }
    currentTotals.set(set.exerciseId, total);
  });

  const newRecords: NewExercisePersonalRecord[] = [];
  const bests: WorkoutCompletionResult["bests"] = [];
  const recordTypesByIndex = new Map<number, Set<PersonalRecordType>>();
  for (const [exerciseId, current] of currentTotals) {
    const prior = priorBests.get(exerciseId) ?? { maxSetWeight: 0, maxWorkoutVolume: 0 };
    const records: PersonalRecordType[] = [];
    if (current.maxSetWeight > prior.maxSetWeight) {
      records.push("top_set_weight");
      const setRecords = recordTypesByIndex.get(current.topWeightIndex) ?? new Set<PersonalRecordType>();
      setRecords.add("top_set_weight");
      recordTypesByIndex.set(current.topWeightIndex, setRecords);
    }
    if (current.workoutVolume > prior.maxWorkoutVolume) {
      records.push("exercise_volume");
      const setRecords = recordTypesByIndex.get(current.bestEffortIndex) ?? new Set<PersonalRecordType>();
      setRecords.add("exercise_volume");
      recordTypesByIndex.set(current.bestEffortIndex, setRecords);
    }
    bests.push({
      exerciseId,
      maxSetWeight: Math.max(prior.maxSetWeight, current.maxSetWeight),
      maxWorkoutVolume: Math.max(prior.maxWorkoutVolume, current.workoutVolume),
    });
    if (records.length) {
      newRecords.push({
        exerciseId,
        exerciseName: current.exerciseName,
        records,
        maxSetWeight: current.maxSetWeight,
        workoutVolume: current.workoutVolume,
      });
    }
  }

  return {
    sets: currentSets.map((set, index) => ({
      ...set,
      ...(recordTypesByIndex.has(index) ? { prTypes: [...recordTypesByIndex.get(index)!] } : {}),
    })),
    celebration: getCelebration(date, priorWorkouts, totalWorkoutVolume),
    personalRecords: newRecords,
    bests,
  };
}
