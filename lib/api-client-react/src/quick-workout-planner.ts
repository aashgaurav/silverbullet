import type { Exercise } from "./generated/api.schemas";
import type { PlannerEquipment } from "./workout-planner";
import { equipmentMatches } from "./workout-planner";

export const QUICK_WORKOUT_GOALS = [
  "full_body",
  "strength",
  "body_pump",
  "energy",
  "cardio",
] as const;

export type QuickWorkoutGoal = typeof QUICK_WORKOUT_GOALS[number];
export type MuscleGroup =
  | "chest" | "shoulders" | "biceps" | "triceps" | "forearms"
  | "abs" | "obliques" | "lats" | "upperBack" | "lowerBack"
  | "quads" | "glutes" | "hamstrings" | "adductors" | "calves";
export type MuscleView = "anterior" | "posterior";
export type MuscleRecoveryState = "recent" | "partial" | "rested" | "unknown" | "no_history";
export type QuickWorkoutMuscleFocus = MuscleGroup;

export const QUICK_WORKOUT_SHOW_MUSCLES: MuscleGroup[] = ["biceps", "triceps", "chest", "shoulders", "quads", "abs"];

export const MUSCLE_GROUPS: { id: MuscleGroup; label: string; view: MuscleView }[] = [
  { id: "chest", label: "Chest", view: "anterior" },
  { id: "shoulders", label: "Shoulders", view: "anterior" },
  { id: "biceps", label: "Biceps", view: "anterior" },
  { id: "triceps", label: "Triceps", view: "posterior" },
  { id: "forearms", label: "Forearms", view: "anterior" },
  { id: "abs", label: "Abdominals", view: "anterior" },
  { id: "obliques", label: "Obliques", view: "anterior" },
  { id: "lats", label: "Lats", view: "posterior" },
  { id: "upperBack", label: "Upper back", view: "posterior" },
  { id: "lowerBack", label: "Lower back", view: "posterior" },
  { id: "quads", label: "Quadriceps", view: "anterior" },
  { id: "glutes", label: "Glutes", view: "posterior" },
  { id: "hamstrings", label: "Hamstrings", view: "posterior" },
  { id: "adductors", label: "Adductors", view: "anterior" },
  { id: "calves", label: "Calves", view: "posterior" },
];
export const QUICK_WORKOUT_ALL_MUSCLES: MuscleGroup[] = MUSCLE_GROUPS.map(({ id }) => id);

const normalizeMuscle = (value: string) => value
  .toLocaleLowerCase()
  .replace(/[_-]+/g, " ")
  .replace(/[^\p{L}\p{N}\s]/gu, " ")
  .replace(/\s+/g, " ")
  .trim();

const muscleAliases: Record<string, MuscleGroup> = {
  chest: "chest", pectoral: "chest", pectorals: "chest", "pectoralis major": "chest",
  "upper chest": "chest", "lower chest": "chest",
  shoulder: "shoulders", shoulders: "shoulders", deltoid: "shoulders", deltoids: "shoulders",
  "front deltoid": "shoulders", "rear deltoid": "shoulders", "lateral deltoid": "shoulders",
  bicep: "biceps", biceps: "biceps", tricep: "triceps", triceps: "triceps",
  forearm: "forearms", forearms: "forearms", brachialis: "forearms",
  abs: "abs", abdominal: "abs", abdominals: "abs", "rectus abdominis": "abs", core: "abs",
  oblique: "obliques", obliques: "obliques", "external obliques": "obliques", "internal obliques": "obliques",
  lat: "lats", lats: "lats", "latissimus dorsi": "lats",
  "upper back": "upperBack", traps: "upperBack", trapezius: "upperBack", "middle back": "upperBack",
  rhomboids: "upperBack", "rhomboid major": "upperBack",
  "lower back": "lowerBack", "erector spinae": "lowerBack", spinal: "lowerBack",
  quad: "quads", quads: "quads", quadriceps: "quads", "quadriceps femoris": "quads",
  glute: "glutes", glutes: "glutes", "gluteus maximus": "glutes", "gluteus medius": "glutes",
  hamstring: "hamstrings", hamstrings: "hamstrings", "biceps femoris": "hamstrings",
  adductor: "adductors", adductors: "adductors", "inner thigh": "adductors",
  calf: "calves", calves: "calves", gastrocnemius: "calves", soleus: "calves",
};

export function canonicalMuscleGroup(value: string | null | undefined): MuscleGroup | null {
  return value ? muscleAliases[normalizeMuscle(value)] ?? null : null;
}

export function mapExerciseMuscles(exercise: Pick<Exercise, "muscleGroup" | "targetMuscleGroup" | "secondaryMuscles">): {
  groups: MuscleGroup[];
  hasUnmappedMetadata: boolean;
} {
  const primary = [exercise.targetMuscleGroup, exercise.muscleGroup]
    .filter((value): value is string => Boolean(value?.trim()));
  const secondary = exercise.secondaryMuscles ?? [];
  const groups = new Set<MuscleGroup>();
  for (const value of [...primary, ...secondary]) {
    const group = canonicalMuscleGroup(value);
    if (group) groups.add(group);
  }
  const unmappedPrimary = primary.length > 0 && !primary.some((value) => canonicalMuscleGroup(value));
  const unmappedSecondary = secondary.some((value) => !canonicalMuscleGroup(value));
  return { groups: [...groups], hasUnmappedMetadata: unmappedPrimary || unmappedSecondary || primary.length === 0 };
}

export type LoggedWorkoutForRecovery = {
  date: string;
  createdAt: string;
  sets: { exerciseId: number; completed?: boolean }[];
};

export type MuscleExposure = {
  group: MuscleGroup;
  occurredAt: string;
  recoveryHours: 24 | 48;
  classification: "compound" | "isolation" | "unknown";
};

export type MuscleRecovery = {
  group: MuscleGroup;
  label: string;
  view: MuscleView;
  state: MuscleRecoveryState;
  lastExposure: MuscleExposure | null;
  hoursSinceExposure: number | null;
  recoveryHours: number | null;
};

const exerciseClassification = (exercise: Exercise): MuscleExposure["classification"] => {
  const category = normalizeMuscle(exercise.category);
  if (category === "compound") return "compound";
  if (category === "isolation" || category === "isolated") return "isolation";
  return "unknown";
};

function workoutTimestamp(workout: LoggedWorkoutForRecovery): string {
  const created = Date.parse(workout.createdAt);
  if (Number.isFinite(created)) return new Date(created).toISOString();
  const date = Date.parse(`${workout.date}T12:00:00`);
  return Number.isFinite(date) ? new Date(date).toISOString() : new Date(0).toISOString();
}

export function deriveMuscleRecovery(
  workouts: LoggedWorkoutForRecovery[],
  exercises: Exercise[],
  now = Date.now(),
): { groups: MuscleRecovery[]; unmappedExerciseCount: number; latestWorkout: LoggedWorkoutForRecovery | null } {
  const exerciseById = new Map(exercises.map((exercise) => [exercise.id, exercise]));
  const latestByGroup = new Map<MuscleGroup, MuscleExposure>();
  let unmappedExerciseCount = 0;

  for (const workout of workouts) {
    const timestamp = workoutTimestamp(workout);
    const exerciseIds = [...new Set(workout.sets
      .filter((set) => set.completed !== false)
      .map((set) => set.exerciseId))];
    for (const exerciseId of exerciseIds) {
      const exercise = exerciseById.get(exerciseId);
      if (!exercise) {
        unmappedExerciseCount += 1;
        continue;
      }
      const mapping = mapExerciseMuscles(exercise);
      const classification = exerciseClassification(exercise);
      if (mapping.hasUnmappedMetadata || classification === "unknown") unmappedExerciseCount += 1;
      if (!mapping.groups.length) continue;
      const exposure: MuscleExposure = {
        group: mapping.groups[0],
        occurredAt: timestamp,
        recoveryHours: classification === "isolation" ? 24 : 48,
        classification,
      };
      for (const group of mapping.groups) {
        const previous = latestByGroup.get(group);
        const time = Date.parse(timestamp);
        const previousTime = previous ? Date.parse(previous.occurredAt) : -Infinity;
        if (!previous || time > previousTime
          || (time === previousTime && exposure.recoveryHours > previous.recoveryHours)) {
          latestByGroup.set(group, { ...exposure, group });
        }
      }
    }
  }

  const latestWorkout = workouts.reduce<LoggedWorkoutForRecovery | null>((latest, workout) => {
    if (!latest) return workout;
    return Date.parse(workoutTimestamp(workout)) > Date.parse(workoutTimestamp(latest)) ? workout : latest;
  }, null);

  return {
    unmappedExerciseCount,
    latestWorkout,
    groups: MUSCLE_GROUPS.map(({ id, label, view }) => {
      const lastExposure = latestByGroup.get(id) ?? null;
      const hoursSinceExposure = lastExposure
        ? Math.max(0, (now - Date.parse(lastExposure.occurredAt)) / 3_600_000)
        : null;
      const recoveryHours = lastExposure?.recoveryHours ?? null;
      const state: MuscleRecoveryState = !lastExposure
        ? unmappedExerciseCount > 0 ? "unknown" : "no_history"
        : hoursSinceExposure! < recoveryHours! / 2
          ? "recent"
          : hoursSinceExposure! < recoveryHours!
            ? "partial"
            : "rested";
      return { group: id, label, view, state, lastExposure, hoursSinceExposure, recoveryHours };
    }),
  };
}

export type QuickWorkoutPrescription = {
  exerciseId: number;
  exerciseName: string;
  sets: number;
  reps?: string;
  durationSeconds?: number;
  restSeconds?: number;
  order: number;
};

export type QuickWorkoutDraft = {
  goal: QuickWorkoutGoal;
  durationMinutes: number;
  estimatedMinutes: number;
  gymProfileId?: number;
  exercises: QuickWorkoutPrescription[];
};

export type QuickWorkoutResult = {
  plan: QuickWorkoutDraft | null;
  reason: "duration" | "no_compatible_exercises" | "insufficient_goal_mix" | null;
  availableExerciseCount: number;
  note: string | null;
};

const resistanceModalities = new Set(["strength", "power", "hypertrophy"]);
const isResistance = (exercise: Exercise) => resistanceModalities.has(exercise.modality ?? "strength");

function scoreExercise(
  exercise: Exercise,
  recoveryByGroup: Map<MuscleGroup, MuscleRecovery>,
  random: () => number,
): number {
  const mapping = mapExerciseMuscles(exercise);
  if (!mapping.groups.length) return -100;
  const values = mapping.groups.map((group) => recoveryByGroup.get(group)?.state ?? "unknown");
  const score = values.reduce((total, state) => total + ({
    rested: 3,
    partial: 0,
    recent: -4,
    unknown: -1,
    no_history: 2,
  }[state]), 0) / values.length;
  return score + random() * 0.01;
}

function estimateExerciseMinutes(
  exercise: Exercise,
  goal: QuickWorkoutGoal,
): number {
  if (exercise.modality === "cardio" || exercise.modality === "hiit") return goal === "cardio" ? 0 : goal === "energy" ? 3 : 5;
  if (goal === "energy") return (2 * 8 * 4 + 45) / 60;
  const sets = 2;
  const reps = goal === "body_pump" ? 12 : 10;
  const rest = 45;
  return (sets * reps * 4 + Math.max(0, sets - 1) * rest) / 60;
}

function prescription(
  exercise: Exercise,
  order: number,
  goal: QuickWorkoutGoal,
  durationSeconds?: number,
): QuickWorkoutPrescription {
  if (exercise.modality === "cardio" || exercise.modality === "hiit") {
    return { exerciseId: exercise.id, exerciseName: exercise.name, sets: 1, durationSeconds: durationSeconds ?? 300, order };
  }
  return {
    exerciseId: exercise.id,
    exerciseName: exercise.name,
    sets: 2,
    reps: goal === "body_pump" ? "12–15" : "8–12",
    restSeconds: 45,
    order,
  };
}

const machineCardioActivity = /\b(treadmill|elliptical|stationary bike|exercise bike|rowing machine|rower|stair climber|stair stepper|spin bike|assault bike|ski erg)\b/;

function requiresCardioMachine(exercise: Exercise): boolean {
  const name = normalizeMuscle(exercise.name);
  const equipment = normalizeMuscle(`${exercise.primaryEquipment ?? ""} ${exercise.equipment ?? ""}`);
  return machineCardioActivity.test(name) || /\b(cardio machine|machine)\b/.test(equipment);
}

function scoreCardioExercise(exercise: Exercise, hasMachine: boolean, random: () => number): number {
  const name = normalizeMuscle(exercise.name);
  if (machineCardioActivity.test(name)) return (hasMachine ? 100 : -100) + random() * 0.1;
  if (/\b(jump rope|jumping rope|skipping)\b/.test(name)) return (hasMachine ? 1 : 6) + random() * 0.1;
  if (/\b(walk|walking|run|running|jog|jogging)\b/.test(name)) return (hasMachine ? 3 : 5) + random() * 0.1;
  return (hasMachine ? 2 : 4) + random() * 0.1;
}

function chooseMuscleBalanced(
  candidates: Exercise[],
  targetCount: number,
  targetMuscles: MuscleGroup[],
  recoveryByGroup: Map<MuscleGroup, MuscleRecovery>,
  random: () => number,
  muscleFocus?: QuickWorkoutMuscleFocus,
  alreadySelected: Exercise[] = [],
): Exercise[] {
  const pool = [...candidates];
  const selected: Exercise[] = [...alreadySelected];
  const additions: Exercise[] = [];
  const recoveryScores = new Map(candidates.map((exercise) => [
    exercise.id,
    scoreExercise(exercise, recoveryByGroup, random),
  ]));

  while (additions.length < targetCount && pool.length) {
    const targetCounts = new Map(targetMuscles.map((group) => [group, 0]));
    const focusCount = muscleFocus
      ? selected.reduce((count, exercise) => count
        + (mapExerciseMuscles(exercise).groups.includes(muscleFocus) ? 1 : 0), 0)
      : 0;
    for (const exercise of selected) {
      for (const group of mapExerciseMuscles(exercise).groups) {
        if (targetCounts.has(group)) targetCounts.set(group, targetCounts.get(group)! + 1);
      }
    }
    pool.sort((left, right) => {
      const diversity = (exercise: Exercise) => {
          const exerciseGroups = mapExerciseMuscles(exercise).groups;
          const groups = exerciseGroups.filter((group) => targetCounts.has(group));
        const uncovered = groups.filter((group) => targetCounts.get(group) === 0).length;
        const balance = groups.reduce((total, group) => total + 1 / (1 + targetCounts.get(group)!), 0);
          const focusBonus = muscleFocus && focusCount === 0
            && exerciseGroups.includes(muscleFocus) ? 2.5 : 0;
          return {
            uncovered,
            balance,
            recovery: (recoveryScores.get(exercise.id) ?? 0) + focusBonus,
          };
      };
      const leftScore = diversity(left);
      const rightScore = diversity(right);
      if (muscleFocus) {
        return rightScore.recovery - leftScore.recovery
          || rightScore.uncovered - leftScore.uncovered
          || rightScore.balance - leftScore.balance
          || left.id - right.id;
      }
      return rightScore.uncovered - leftScore.uncovered
        || rightScore.balance - leftScore.balance
        || rightScore.recovery - leftScore.recovery
        || left.id - right.id;
    });
    const next = pool.shift()!;
    selected.push(next);
    additions.push(next);
  }

  return additions;
}

export function buildQuickWorkout(input: {
  goal: QuickWorkoutGoal;
  durationMinutes: number;
  equipment: PlannerEquipment[];
  exercises: Exercise[];
  recovery: MuscleRecovery[];
  muscleFocus?: QuickWorkoutMuscleFocus;
  muscleTargets?: MuscleGroup[];
  random?: () => number;
}): QuickWorkoutResult {
  if (!Number.isInteger(input.durationMinutes) || input.durationMinutes < 10 || input.durationMinutes > 120) {
    return { plan: null, reason: "duration", availableExerciseCount: 0, note: null };
  }
  const { goal, durationMinutes } = input;
  const muscleFocus = goal === "cardio" ? undefined : input.muscleFocus;
  const targetMuscles = goal === "strength"
    ? [...new Set(input.muscleTargets ?? QUICK_WORKOUT_SHOW_MUSCLES)]
    : goal === "cardio" ? [] : QUICK_WORKOUT_SHOW_MUSCLES;
  const available = new Set(input.equipment.map(normalizeMuscle));
  const recoveryByGroup = new Map(input.recovery.map((item) => [item.group, item]));
  const random = input.random ?? Math.random;
  const compatible = input.exercises.filter((exercise) => equipmentMatches(exercise, available));
  let candidates: Exercise[];
  let note: string | null = null;

  if (goal === "cardio") {
    candidates = compatible.filter((exercise) =>
      exercise.modality === "cardio"
        && (!requiresCardioMachine(exercise) || available.has("machine")),
    );
  } else if (goal === "energy") {
    candidates = compatible.filter((exercise) => exercise.modality === "hiit" || isResistance(exercise));
  } else {
    candidates = compatible.filter(isResistance);
    if (goal === "strength") {
      candidates = candidates.filter((exercise) => exerciseClassification(exercise) === "compound");
    } else if (goal === "body_pump") {
      const hasIsolation = candidates.some((exercise) => exerciseClassification(exercise) === "isolation");
      const hasCompound = candidates.some((exercise) => exerciseClassification(exercise) === "compound");
      if (!hasIsolation || !hasCompound) {
        note = "The available library cannot provide both isolation and compound movements for a full mix.";
      }
    }
  }

  if (goal === "strength") {
    candidates = targetMuscles.length
      ? candidates.filter((exercise) => mapExerciseMuscles(exercise).groups.some((group) => targetMuscles.includes(group)))
      : [];
    if (!targetMuscles.length) note = "Select at least one muscle group for a strength workout.";
  }

  const focusAvailable = muscleFocus
    ? candidates.some((exercise) => (goal === "energy" ? isResistance(exercise) : true)
      && (goal !== "body_pump"
        || ["compound", "isolation"].includes(exerciseClassification(exercise)))
      && mapExerciseMuscles(exercise).groups.includes(muscleFocus))
    : true;
  if (muscleFocus && !focusAvailable) {
    const label = MUSCLE_GROUPS.find((item) => item.id === muscleFocus)?.label ?? muscleFocus;
    note = `No compatible ${label.toLowerCase()} exercises were available for this style, equipment, and selected muscle groups. Other compatible exercises were used when possible.`;
  }

  const scored = candidates
    .filter((exercise) => mapExerciseMuscles(exercise).groups.length > 0 || goal === "cardio" || exercise.modality === "hiit")
    .map((exercise) => ({ exercise, score: scoreExercise(exercise, recoveryByGroup, random) }))
    .sort((left, right) => right.score - left.score || left.exercise.id - right.exercise.id)
    .map(({ exercise }) => exercise);
  if (!scored.length) {
    return {
      plan: null,
      reason: "no_compatible_exercises",
      availableExerciseCount: compatible.length,
      note,
    };
  }

  if (goal === "cardio") {
    const cardioScores = new Map(scored.map((exercise) => [
      exercise.id,
      scoreCardioExercise(exercise, available.has("machine"), random),
    ]));
    const exercise = [...scored].sort((left, right) =>
      (cardioScores.get(right.id) ?? 0) - (cardioScores.get(left.id) ?? 0) || left.id - right.id,
    )[0];
    return {
      plan: {
        goal,
        durationMinutes,
        estimatedMinutes: durationMinutes,
        exercises: [prescription(exercise, 0, goal, Math.max(60, (durationMinutes - 3) * 60))],
      },
      reason: null,
      availableExerciseCount: scored.length,
      note,
    };
  }

  const strengthCandidates = scored.filter(isResistance);
  const hiitCandidates = scored.filter((exercise) => exercise.modality === "hiit");
  if (goal === "energy" && (!strengthCandidates.length || !hiitCandidates.length)) {
    return {
      plan: null,
      reason: "insufficient_goal_mix",
      availableExerciseCount: scored.length,
      note: "Energy needs at least one compatible HIIT-style exercise and one resistance exercise.",
    };
  }

  const targetCount = Math.min(6, Math.max(1, Math.floor((durationMinutes - 4) / 3)));
  const selected: Exercise[] = [];
  if (goal === "energy" && hiitCandidates.length && strengthCandidates.length) {
    selected.push(
      hiitCandidates[0],
      chooseMuscleBalanced(strengthCandidates, 1, targetMuscles, recoveryByGroup, random, muscleFocus)[0],
    );
  }
  const showIsolation = scored.filter((exercise) =>
    exerciseClassification(exercise) === "isolation"
      && mapExerciseMuscles(exercise).groups.some((group) => QUICK_WORKOUT_SHOW_MUSCLES.includes(group)));
  const otherIsolation = scored.filter((exercise) => exerciseClassification(exercise) === "isolation" && !showIsolation.includes(exercise));
  const compounds = scored.filter((exercise) => exerciseClassification(exercise) === "compound");
  const remainingCandidates = goal === "body_pump"
    ? [...showIsolation, ...otherIsolation, ...compounds]
    : goal === "energy"
      ? scored
      : [...scored];
  let reservedBodyPumpFocus: Exercise | undefined;
  if (goal === "body_pump" && muscleFocus && focusAvailable) {
    const focusCandidates = remainingCandidates.filter((exercise) =>
      mapExerciseMuscles(exercise).groups.includes(muscleFocus),
    );
    const focusIsolations = focusCandidates.filter((exercise) =>
      exerciseClassification(exercise) === "isolation",
    );
    const hasIsolation = showIsolation.length > 0 || otherIsolation.length > 0;
    const canFitTwoExercises = focusCandidates.length > 0
      && 4 + 2 * (estimateExerciseMinutes(focusCandidates[0], goal) + 1) <= durationMinutes;

    // A single-exercise Body pump plan must use isolation when the library can
    // provide it. Otherwise, reserve the focus before recovery ranking or
    // style balancing can remove it.
    if (!hasIsolation || canFitTwoExercises || focusIsolations.length) {
      reservedBodyPumpFocus = !canFitTwoExercises && hasIsolation
        ? focusIsolations[0]
        : focusCandidates[0];
    }
  }
  const availableToSelect = remainingCandidates.filter((exercise) =>
    !selected.some((item) => item.id === exercise.id)
      && exercise.id !== reservedBodyPumpFocus?.id,
  );
  if (reservedBodyPumpFocus) selected.push(reservedBodyPumpFocus);
  selected.push(...chooseMuscleBalanced(
    availableToSelect,
    Math.max(0, targetCount - selected.length),
    targetMuscles,
    recoveryByGroup,
    random,
    goal === "body_pump" ? undefined : muscleFocus,
    selected,
  ));

  if (goal === "energy" && hiitCandidates.length && strengthCandidates.length) {
    const energySelected = selected.some((exercise) => exercise.modality === "hiit")
      && selected.some(isResistance);
    if (!energySelected) {
      return { plan: null, reason: "insufficient_goal_mix", availableExerciseCount: scored.length, note };
    }
  }
  if (goal === "body_pump") {
    let isolationCount = selected.filter((exercise) => exerciseClassification(exercise) === "isolation").length;
    if (isolationCount < Math.ceil(selected.length / 2) && (showIsolation.length || otherIsolation.length)) {
      const favored = [...showIsolation, ...otherIsolation];
      for (const exercise of favored) {
        if (selected.some((item) => item.id === exercise.id)) continue;
        if (isolationCount >= Math.ceil(selected.length / 2) || selected.length <= isolationCount) break;
        const replaceAt = selected.findIndex((item) =>
          item.id !== reservedBodyPumpFocus?.id
            && exerciseClassification(item) !== "isolation",
        );
        if (replaceAt < 0) break;
        selected[replaceAt] = exercise;
        isolationCount += 1;
      }
    }
  }

  let usedMinutes = 4;
  const timeLimited = selected.filter((exercise) => {
    const minutes = estimateExerciseMinutes(exercise, goal) + 1;
    if (usedMinutes + minutes > durationMinutes && selected.length > 1) return false;
    usedMinutes += minutes;
    return true;
  });
  const finalSelection = timeLimited.length ? timeLimited : selected.slice(0, 1);
  let isolationSelected = finalSelection.filter((exercise) => exerciseClassification(exercise) === "isolation").length;
  if (goal === "body_pump" && isolationSelected < Math.ceil(finalSelection.length / 2) && (showIsolation.length || otherIsolation.length)) {
    for (const exercise of [...showIsolation, ...otherIsolation]) {
      if (isolationSelected >= Math.ceil(finalSelection.length / 2)) break;
      if (finalSelection.some((item) => item.id === exercise.id)) continue;
      const replaceAt = finalSelection.findIndex((item) =>
        item.id !== reservedBodyPumpFocus?.id
          && exerciseClassification(item) !== "isolation",
      );
      if (replaceAt >= 0) {
        finalSelection[replaceAt] = exercise;
        isolationSelected += 1;
      }
    }
  }
  const covered = new Set(finalSelection.flatMap((exercise) => mapExerciseMuscles(exercise).groups));
  const omitted = targetMuscles
    .filter((group) => !covered.has(group))
    .map((group) => MUSCLE_GROUPS.find((item) => item.id === group)?.label ?? group);
  if (omitted.length) {
    note = [note, `This session could not include ${omitted.join(", ")} with the selected duration, equipment, and available exercise metadata.`]
      .filter(Boolean)
      .join(" ");
  }
  if (muscleFocus && focusAvailable
    && !finalSelection.some((exercise) => mapExerciseMuscles(exercise).groups.includes(muscleFocus))) {
    const focusLabel = MUSCLE_GROUPS.find((item) => item.id === muscleFocus)?.label ?? muscleFocus;
    const focusNote = goal === "body_pump"
      ? `The selected ${focusLabel.toLowerCase()} focus could not fit within the duration while keeping the Body pump exercise mix. Other compatible exercises were used when possible.`
      : "The selected focus group could not fit within this session's recovery and duration constraints.";
    note = [note, focusNote]
      .filter(Boolean)
      .join(" ");
  }

  return {
    plan: {
      goal,
      durationMinutes,
      estimatedMinutes: Math.min(durationMinutes, Math.ceil(usedMinutes)),
      exercises: finalSelection.map((exercise, order) => prescription(exercise, order, goal)),
    },
    reason: null,
    availableExerciseCount: scored.length,
    note,
  };
}

export function parseQuickWorkoutDraft(value: string | null | undefined): QuickWorkoutDraft | null {
  if (!value) return null;
  try {
    const parsed = JSON.parse(value);
    if (!parsed || !QUICK_WORKOUT_GOALS.includes(parsed.goal) || !Number.isInteger(parsed.durationMinutes)
      || parsed.durationMinutes < 15 || parsed.durationMinutes > 90
      || !Number.isInteger(parsed.estimatedMinutes) || parsed.estimatedMinutes < 1 || parsed.estimatedMinutes > parsed.durationMinutes
      || (parsed.gymProfileId !== undefined && (!Number.isInteger(parsed.gymProfileId) || parsed.gymProfileId <= 0))
      || !Array.isArray(parsed.exercises) || parsed.exercises.length === 0) return null;
    const exercises = parsed.exercises.map((item: any, order: number) => {
      if (!Number.isInteger(item.exerciseId) || item.exerciseId <= 0
        || !Number.isInteger(item.sets) || item.sets < 1 || item.sets > 20
        || (item.reps !== undefined && typeof item.reps !== "string")
        || (item.durationSeconds !== undefined && (!Number.isInteger(item.durationSeconds) || item.durationSeconds < 1))) {
        return null;
      }
      return {
        exerciseId: item.exerciseId,
        exerciseName: typeof item.exerciseName === "string" ? item.exerciseName : "Exercise",
        sets: item.sets,
        ...(item.reps === undefined ? {} : { reps: item.reps }),
        ...(item.durationSeconds === undefined ? {} : { durationSeconds: item.durationSeconds }),
        ...(Number.isInteger(item.restSeconds) ? { restSeconds: item.restSeconds } : {}),
        order,
      };
    });
    if (exercises.some((item: QuickWorkoutPrescription | null) => item === null)) return null;
    return {
      goal: parsed.goal,
      durationMinutes: parsed.durationMinutes,
      estimatedMinutes: parsed.estimatedMinutes,
      ...(parsed.gymProfileId === undefined ? {} : { gymProfileId: parsed.gymProfileId }),
      exercises,
    };
  } catch {
    return null;
  }
}

export function quickWorkoutDraftPath(draft: QuickWorkoutDraft): string {
  return `/workouts/new?quickPlan=${encodeURIComponent(JSON.stringify(draft))}`;
}
