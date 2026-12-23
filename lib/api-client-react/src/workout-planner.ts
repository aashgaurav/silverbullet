import type { Exercise, GymProfile } from "./generated/api.schemas";

export type PlannerGoal =
  | "weight_loss"
  | "muscle_gain"
  | "muscle_maintenance"
  | "muscle_endurance"
  | "cardio_capacity";

export type PlannerExerciseVariety = "standard" | "high";

export type PlannerSetupType =
  | "saved_profile"
  | "bodyweight"
  | "home_gym"
  | "full_commercial_gym";

export type PlannerEquipment =
  | "barbell"
  | "dumbbell"
  | "kettlebell"
  | "macebell"
  | "rings"
  | "bodyweight"
  | "bodyweight+weight"
  | "cable"
  | "machine"
  | "bands"
  | "trx"
  | "sandbag"
  | "plate"
  | "landmine"
  | "foam roller"
  | "mini band/glute loop"
  | "heavy bag"
  | "double-ended bag"
  | "cardio"
  | "other";

export interface PlannerEquipmentContext {
  setupType: PlannerSetupType;
  gymProfileId: number | null;
  profileName: string | null;
  availableEquipment: PlannerEquipment[];
}

export interface PlannerExercise {
  exerciseId: number;
  exerciseName: string;
  sets: number;
  reps?: string;
  durationSeconds?: number;
  restSeconds?: number;
  order: number;
}

export interface PlannerRoutine {
  name: string;
  dayOfWeek: string;
  exercises: PlannerExercise[];
  timeEstimate: PlannerTimeEstimate;
}

export interface PlannerTimeEstimate {
  targetMinutes: number;
  warmupMinutes: number;
  exerciseMinutes: number;
  restMinutes: number;
  transitionMinutes: number;
  totalMinutes: number;
  overTargetMinutes: number;
}

export interface PlannerPlan {
  goal: PlannerGoal;
  exerciseVariety: PlannerExerciseVariety;
  daysPerWeek: number;
  weeklySchedule: string[];
  timeEstimateAssumptions: string;
  mesocycleWeeks: number;
  mesocycleRationale: string;
  weeklyStructure: string;
  progression: string;
  recovery: string;
  routines: PlannerRoutine[];
}

export interface PlannerResult {
  plan: PlannerPlan | null;
  reason: "frequency" | "duration" | "insufficient_equipment" | "insufficient_variety" | null;
  availableExerciseCount: number;
  requiredExerciseCount: number;
  compatibleCardioExerciseCount: number;
}

export const PLANNER_ADVISORY =
  "These workout suggestions are general fitness information, not medical advice or a program prescribed by a physician. If you have a health condition—including high blood pressure or a heart condition—or are unsure whether exercise is safe for you, speak with your healthcare professional before beginning. Follow any care plan they provide.";

export const PLANNER_CLEARANCE_WARNING =
  "Because you indicated a health condition or limitation, speak with your healthcare professional before beginning exercise. This planner does not assess or medically tailor your program.";

export const PLANNER_SOURCES = [
  {
    label: "WHO Guidelines on Physical Activity and Sedentary Behaviour (2020)",
    url: "https://iris.who.int/handle/10665/336656",
    note: "Adults: 150–300 minutes of moderate aerobic activity, or equivalent vigorous activity, plus muscle strengthening on 2 or more days each week.",
  },
  {
    label: "Currier et al., British Journal of Sports Medicine (2023)",
    url: "https://bjsm.bmj.com/content/57/18/1211",
    note: "Systematic review and network meta-analysis: varied resistance prescriptions improved strength and hypertrophy; higher loads ranked well for strength and higher weekly set volumes for hypertrophy.",
  },
  {
    label: "Currier et al., ACSM Position Stand (2026)",
    url: "https://pubmed.ncbi.nlm.nih.gov/41843416/",
    note: "Overview of systematic reviews on resistance training and physical function in healthy adults; supports adapting volume, load and frequency to the goal and person.",
  },
] as const;

export const PLANNER_EQUIPMENT_PRESETS: Record<Exclude<PlannerSetupType, "saved_profile">, PlannerEquipment[]> = {
  bodyweight: ["bodyweight"],
  home_gym: ["bodyweight", "dumbbell", "kettlebell", "bands", "trx", "cardio"],
  full_commercial_gym: [
    "bodyweight", "barbell", "dumbbell", "kettlebell", "cable", "machine",
    "rings", "bands", "trx", "plate", "landmine", "cardio",
  ],
};

export const PLANNER_EQUIPMENT_OPTIONS: { value: PlannerEquipment; label: string }[] = [
  { value: "bodyweight", label: "Bodyweight" },
  { value: "barbell", label: "Barbell" },
  { value: "dumbbell", label: "Dumbbells" },
  { value: "kettlebell", label: "Kettlebells" },
  { value: "macebell", label: "Macebell" },
  { value: "bodyweight+weight", label: "Weighted bodyweight equipment" },
  { value: "cable", label: "Cable" },
  { value: "machine", label: "Machines" },
  { value: "bands", label: "Resistance bands" },
  { value: "rings", label: "Rings" },
  { value: "trx", label: "Suspension trainer" },
  { value: "sandbag", label: "Sandbag" },
  { value: "plate", label: "Weight plates" },
  { value: "landmine", label: "Landmine" },
  { value: "foam roller", label: "Foam roller" },
  { value: "mini band/glute loop", label: "Mini bands" },
  { value: "heavy bag", label: "Heavy bag" },
  { value: "double-ended bag", label: "Double-ended bag" },
  { value: "cardio", label: "Cardio equipment" },
  { value: "other", label: "Other equipment" },
];

export function goalLabel(goal: PlannerGoal): string {
  return {
    weight_loss: "Weight loss",
    muscle_gain: "Muscle gain",
    muscle_maintenance: "Muscle maintenance",
    muscle_endurance: "Muscle endurance",
    cardio_capacity: "Cardio capacity",
  }[goal];
}

const goalRules: Record<PlannerGoal, { weeks: number; sets: number; reps: string; restSeconds: number; mode: "resistance" | "endurance" | "cardio"; progression: string }> = {
  weight_loss: {
    weeks: 8, sets: 3, reps: "8–12", restSeconds: 90, mode: "resistance",
    progression: "Keep the listed effort manageable. When all sets reach the top of the rep range with good form, make a small increase only if the equipment allows; otherwise add a rep or keep the load steady. Add general aerobic activity gradually toward public-health guidance. Training alone does not guarantee weight loss.",
  },
  muscle_gain: {
    weeks: 8, sets: 3, reps: "8–12", restSeconds: 90, mode: "resistance",
    progression: "Use a controlled range of motion and finish sets with repetitions still in reserve. Build consistent work first; when every set reaches the top of the range comfortably, make a small load increase or add a repetition. No starting loads are assumed.",
  },
  muscle_maintenance: {
    weeks: 8, sets: 2, reps: "8–12", restSeconds: 90, mode: "resistance",
    progression: "Repeat the planned movements at a manageable effort. Maintain the same load or repetitions when recovery is limited; progress only when the current work feels comfortably repeatable.",
  },
  muscle_endurance: {
    weeks: 6, sets: 2, reps: "12–20", restSeconds: 60, mode: "endurance",
    progression: "Keep resistance light enough for controlled higher-repetition sets. Add repetitions within the range before considering a small load increase; stop when technique changes.",
  },
  cardio_capacity: {
    weeks: 8, sets: 1, reps: "", restSeconds: 0, mode: "cardio",
    progression: "Begin at a conversational, manageable pace and increase duration gradually rather than adding hard intervals abruptly. Use vigorous intervals only when appropriate for you; this plan does not assess exercise readiness.",
  },
};

const weeklyWorkoutPositions: Record<number, number[]> = {
  1: [0],
  2: [0, 3],
  3: [0, 2, 4],
  4: [0, 1, 3, 4],
  5: [0, 1, 2, 4, 5],
  6: [0, 1, 2, 4, 5, 6],
};

function buildWeeklySchedule(daysPerWeek: number): string[] {
  const workoutPositions = new Set(weeklyWorkoutPositions[daysPerWeek]);
  let workoutIndex = 0;
  return Array.from({ length: 7 }, (_, dayIndex) =>
    workoutPositions.has(dayIndex) ? `Workout Day ${++workoutIndex}` : "Rest Day");
}

export const PLANNER_SESSION_MINUTES = { min: 15, max: 120 } as const;
const WARMUP_MINUTES = 5;
const TRANSITION_MINUTES = 1;
const SECONDS_PER_REP = 4;
const DEDICATED_CARDIO_MINUTES = 10;
const MAX_EXERCISES_PER_SESSION = 6;

const normalize = (value: string) => value
  .toLocaleLowerCase()
  .replace(/[_-]+/g, " ")
  .replace(/[^\p{L}\p{N}+/\s]/gu, " ")
  .replace(/\s+/g, " ")
  .trim();

export function equipmentMatches(exercise: Exercise, available: Set<string>) {
  const equipmentText = [exercise.primaryEquipment, exercise.equipment]
    .filter((value): value is string => typeof value === "string" && value.trim().length > 0)
    .flatMap((value) => value.split(/[,;/|]+/))
    .map(normalize)
    .filter(Boolean);
  if (!equipmentText.length) return false;
  if (equipmentText.some((required) => required === "bodyweight" || required === "no equipment" || required === "none")) {
    return available.has("bodyweight");
  }

  const aliases: Record<string, PlannerEquipment[]> = {
    dumbbells: ["dumbbell"],
    "weight machine": ["machine"],
    "resistance band": ["bands", "mini band/glute loop"],
    "exercise bike": ["cardio"],
    treadmill: ["cardio"],
    "rowing machine": ["cardio"],
    "pull up bar": ["bodyweight"],
    "pull up": ["bodyweight"],
  };
  return equipmentText.some((required) => {
    if (aliases[required]?.some((category) => available.has(category))) return true;
    return [...available].some((category) => {
      const categoryText = normalize(category);
      return required === categoryText || required.includes(categoryText) || categoryText.includes(required);
    });
  });
}

function selectExercises(
  exercises: Exercise[],
  goal: PlannerGoal,
  available: Set<string>,
): Exercise[] {
  const rule = goalRules[goal];
  return exercises.filter((exercise) => {
    if (!equipmentMatches(exercise, available)) return false;
    const modality = exercise.modality ?? "strength";
    if (rule.mode === "cardio") return modality === "cardio" || modality === "hiit";
    if (rule.mode === "endurance") return ["strength", "hypertrophy", "power", "timed"].includes(modality);
    return ["strength", "hypertrophy", "power"].includes(modality);
  });
}

export function compatibleCardioExerciseCount(equipment: PlannerEquipment[], exercises: Exercise[]): number {
  const available = new Set(equipment.map(normalize));
  return exercises.filter((exercise) => {
    const modality = exercise.modality ?? "strength";
    return (modality === "cardio" || modality === "hiit") && equipmentMatches(exercise, available);
  }).length;
}

export function getOptionalCardioAvailability(
  goal: PlannerGoal,
  daysPerWeek: number,
  equipment: PlannerEquipment[],
  exercises: Exercise[],
): {
  showOption: boolean;
  canInclude: boolean;
  compatibleExerciseCount: number;
  requiredExerciseCount: number;
} {
  const compatibleExerciseCount = compatibleCardioExerciseCount(equipment, exercises);
  const showOption = goal !== "cardio_capacity";

  return {
    showOption,
    canInclude: showOption
      && Number.isInteger(daysPerWeek)
      && daysPerWeek > 0
      && compatibleExerciseCount > 0,
    compatibleExerciseCount,
    requiredExerciseCount: 1,
  };
}

function exercisePrescription(
  exercise: Exercise,
  goal: PlannerGoal,
  order: number,
  overrides: { sets?: number; durationSeconds?: number } = {},
): PlannerExercise {
  const rule = goalRules[goal];
  const modality = exercise.modality ?? "strength";
  if (modality === "cardio") {
    return { exerciseId: exercise.id, exerciseName: exercise.name, sets: 1, durationSeconds: overrides.durationSeconds ?? 1200, order };
  }
  if (modality === "hiit") {
    return { exerciseId: exercise.id, exerciseName: exercise.name, sets: 1, durationSeconds: overrides.durationSeconds ?? 600, order };
  }
  if (modality === "timed" || modality === "yoga" || modality === "stretching") {
    return { exerciseId: exercise.id, exerciseName: exercise.name, sets: overrides.sets ?? 2, durationSeconds: 30, restSeconds: 30, order };
  }
  return {
    exerciseId: exercise.id,
    exerciseName: exercise.name,
    sets: overrides.sets ?? rule.sets,
    reps: rule.reps,
    restSeconds: rule.restSeconds,
    order,
  };
}

function representativeRepCount(reps: string | undefined): number {
  const values = reps?.match(/\d+/g)?.map(Number) ?? [];
  if (values.length >= 2) return Math.round((values[0] + values[1]) / 2);
  return values[0] ?? 10;
}

function estimateRoutineTime(exercises: PlannerExercise[], targetMinutes: number): PlannerTimeEstimate {
  let exerciseSeconds = 0;
  let restSeconds = 0;
  for (const exercise of exercises) {
    exerciseSeconds += exercise.durationSeconds !== undefined
      ? exercise.durationSeconds * exercise.sets
      : representativeRepCount(exercise.reps) * SECONDS_PER_REP * exercise.sets;
    restSeconds += (exercise.restSeconds ?? 0) * Math.max(0, exercise.sets - 1);
  }
  const warmupMinutes = WARMUP_MINUTES;
  const exerciseMinutes = Math.ceil(exerciseSeconds / 60);
  const restMinutes = Math.ceil(restSeconds / 60);
  const transitionMinutes = Math.max(0, exercises.length - 1) * TRANSITION_MINUTES;
  const totalMinutes = warmupMinutes + exerciseMinutes + restMinutes + transitionMinutes;
  return {
    targetMinutes,
    warmupMinutes,
    exerciseMinutes,
    restMinutes,
    transitionMinutes,
    totalMinutes,
    overTargetMinutes: Math.max(0, totalMinutes - targetMinutes),
  };
}

function buildResistanceRoutine(
  goal: PlannerGoal,
  candidates: Exercise[],
  start: number,
  sessionMinutes: number,
  cardioExercise?: Exercise,
): PlannerExercise[] {
  const rule = goalRules[goal];
  const requiredPerWorkout = 3;
  const minimumSets = 2;
  const maximumSets = Math.min(5, rule.sets + 2);
  const selected = Array.from({ length: requiredPerWorkout }, (_, index) =>
    exercisePrescription(candidates[(start + index) % candidates.length], goal, index, { sets: rule.sets }));
  if (cardioExercise) {
    selected.push(exercisePrescription(cardioExercise, goal, selected.length, {
      durationSeconds: DEDICATED_CARDIO_MINUTES * 60,
    }));
  }
  const isDedicatedCardio = (item: PlannerExercise) => cardioExercise?.id === item.exerciseId;

  const fitsTarget = (prescription: PlannerExercise[]) =>
    estimateRoutineTime(prescription, sessionMinutes).totalMinutes <= sessionMinutes;

  while (!fitsTarget(selected) && selected.some((item) => !isDedicatedCardio(item) && item.sets > minimumSets)) {
    const next = [...selected].reverse().find((item) => !isDedicatedCardio(item) && item.sets > minimumSets);
    if (!next) break;
    next.sets -= 1;
  }

  while (selected.filter((item) => !isDedicatedCardio(item)).length < Math.min(candidates.length, MAX_EXERCISES_PER_SESSION)) {
    const resistanceCount = selected.filter((item) => !isDedicatedCardio(item)).length;
    const nextExercise = exercisePrescription(
      candidates[(start + resistanceCount) % candidates.length],
      goal,
      selected.length,
      { sets: rule.sets },
    );
    if (!fitsTarget([...selected, nextExercise])) break;
    selected.push(nextExercise);
  }

  while (true) {
    const candidatesForAnotherSet = selected.filter((item) =>
      !isDedicatedCardio(item) && item.sets < maximumSets);
    let addedSet = false;
    for (const item of candidatesForAnotherSet) {
      const updated = selected.map((entry) => entry === item ? { ...entry, sets: entry.sets + 1 } : entry);
      if (!fitsTarget(updated)) continue;
      item.sets += 1;
      addedSet = true;
      break;
    }
    if (!addedSet) break;

    const resistanceCount = selected.filter((item) => !isDedicatedCardio(item)).length;
    if (resistanceCount >= Math.min(candidates.length, MAX_EXERCISES_PER_SESSION)) continue;
    const nextExercise = exercisePrescription(
      candidates[(start + resistanceCount) % candidates.length],
      goal,
      selected.length,
      { sets: rule.sets },
    );
    if (fitsTarget([...selected, nextExercise])) selected.push(nextExercise);
  }

  return selected.map((item, order) => ({ ...item, order }));
}

function shuffled<T>(items: T[], random: () => number): T[] {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1));
    [result[index], result[swapIndex]] = [result[swapIndex], result[index]];
  }
  return result;
}

function sessionLetter(index: number): string {
  let current = index + 1;
  let label = "";
  while (current > 0) {
    const remainder = (current - 1) % 26;
    label = String.fromCharCode(65 + remainder) + label;
    current = Math.floor((current - 1) / 26);
  }
  return label;
}

function everySessionChangesExerciseList(left: PlannerRoutine[], right: PlannerRoutine[]): boolean {
  return left.length === right.length && left.every((routine, index) => {
    const currentIds = routine.exercises.map((exercise) => exercise.exerciseId).sort((a, b) => a - b);
    const previousIds = right[index].exercises.map((exercise) => exercise.exerciseId).sort((a, b) => a - b);
    return currentIds.length !== previousIds.length
      || currentIds.some((id, exerciseIndex) => id !== previousIds[exerciseIndex]);
  });
}

export function buildWorkoutPlan(input: {
  goal: PlannerGoal;
  exerciseVariety?: PlannerExerciseVariety;
  daysPerWeek: number;
  sessionMinutes: number;
  includeCardio?: boolean;
  equipmentContext: PlannerEquipmentContext;
  exercises: Exercise[];
  random?: () => number;
}): PlannerResult {
  const exerciseVariety = input.exerciseVariety ?? "standard";
  const random = input.random ?? Math.random;
  if (!Number.isInteger(input.daysPerWeek) || input.daysPerWeek < 1 || input.daysPerWeek > 6) {
    return {
      plan: null,
      reason: "frequency",
      availableExerciseCount: 0,
      requiredExerciseCount: 0,
      compatibleCardioExerciseCount: 0,
    };
  }
  if (!Number.isInteger(input.sessionMinutes)
    || input.sessionMinutes < PLANNER_SESSION_MINUTES.min
    || input.sessionMinutes > PLANNER_SESSION_MINUTES.max) {
    return {
      plan: null,
      reason: "duration",
      availableExerciseCount: 0,
      requiredExerciseCount: 0,
      compatibleCardioExerciseCount: 0,
    };
  }
  const available = new Set(input.equipmentContext.availableEquipment.map(normalize));
  const candidates = shuffled(selectExercises(input.exercises, input.goal, available), random);
  const compatibleCardio = shuffled(input.exercises.filter((exercise) =>
    equipmentMatches(exercise, available) && (exercise.modality === "cardio" || exercise.modality === "hiit")), random);
  const compatibleCardioCount = compatibleCardio.length;
  const rule = goalRules[input.goal];
  const rotationCount = exerciseVariety === "high" ? Math.ceil(rule.weeks / 2) : 1;
  const requiredPerWorkout = rule.mode === "cardio" ? 2 : 3;
  const requiredWeeklyExercises = requiredPerWorkout * input.daysPerWeek;
  const selectedCardio = input.includeCardio && input.goal !== "cardio_capacity" ? compatibleCardio : [];
  if (candidates.length < requiredPerWorkout) {
    return {
      plan: null,
      reason: "insufficient_equipment",
      availableExerciseCount: candidates.length,
      requiredExerciseCount: requiredPerWorkout,
      compatibleCardioExerciseCount: compatibleCardioCount,
    };
  }
  const requiredExerciseCount = requiredWeeklyExercises
    + (exerciseVariety === "high" ? 1 : 0)
    + (input.includeCardio && input.goal !== "cardio_capacity" ? 1 : 0);
  if (candidates.length < requiredWeeklyExercises
    || (exerciseVariety === "high" && candidates.length <= requiredWeeklyExercises)
    || (input.includeCardio && input.goal !== "cardio_capacity" && selectedCardio.length === 0)) {
    return {
      plan: null,
      reason: "insufficient_variety",
      availableExerciseCount: candidates.length + selectedCardio.length,
      requiredExerciseCount,
      compatibleCardioExerciseCount: compatibleCardioCount,
    };
  }

  const routineNoun = input.goal === "cardio_capacity"
    ? "Cardio"
    : input.goal === "muscle_endurance"
      ? "Endurance"
      : input.goal === "weight_loss"
        ? selectedCardio.length ? "Strength + cardio" : "Strength"
        : selectedCardio.length ? "Full body + cardio" : "Full body";
  const weeklySchedule = buildWeeklySchedule(input.daysPerWeek);
  const workoutDayLabels = weeklySchedule.filter((label) => label.startsWith("Workout Day"));
  const sixWorkoutRecoveryNote = input.daysPerWeek === 6
    ? "With six workouts per week, rest days between workouts are recommended to allow muscles to recover. This schedule includes one full rest day; consider fewer sessions if you need more recovery."
    : "";
  const buildRotation = (rotationIndex: number, offset: number): PlannerRoutine[] => {
    const rotatedCandidates = [...candidates.slice(offset), ...candidates.slice(0, offset)];
    const sessionPools = Array.from({ length: input.daysPerWeek }, () => [] as Exercise[]);
    rotatedCandidates.forEach((exercise, index) => sessionPools[index % input.daysPerWeek].push(exercise));

    const cardioOffset = exerciseVariety === "high" && selectedCardio.length
      ? offset % selectedCardio.length
      : 0;
    const rotatedCardio = [...selectedCardio.slice(cardioOffset), ...selectedCardio.slice(0, cardioOffset)];
    const weekStart = rotationIndex * 2 + 1;
    const weekEnd = Math.min(weekStart + 1, rule.weeks);
    return sessionPools.map((sessionPool, dayIndex) => {
      let prescriptions: PlannerExercise[];
      if (rule.mode === "cardio") {
        const selected = sessionPool.slice(0, requiredPerWorkout);
        const transitions = Math.max(0, selected.length - 1) * TRANSITION_MINUTES * 60;
        const availableCardioSeconds = Math.max(
          60,
          input.sessionMinutes * 60 - WARMUP_MINUTES * 60 - transitions,
        );
        const secondsPerExercise = Math.floor(availableCardioSeconds / selected.length);
        prescriptions = selected.map((exercise, order) =>
          exercisePrescription(exercise, input.goal, order, { durationSeconds: secondsPerExercise }));
      } else {
        prescriptions = buildResistanceRoutine(
          input.goal,
          sessionPool,
          0,
          input.sessionMinutes,
          rotatedCardio.length ? rotatedCardio[dayIndex % rotatedCardio.length] : undefined,
        );
      }
      const routineIndex = rotationIndex * input.daysPerWeek + dayIndex;
      return {
        name: `${routineNoun} ${sessionLetter(routineIndex)}`,
        dayOfWeek: exerciseVariety === "high"
          ? `Weeks ${weekStart}–${weekEnd} · ${workoutDayLabels[dayIndex]}`
          : workoutDayLabels[dayIndex],
        exercises: prescriptions,
        timeEstimate: estimateRoutineTime(prescriptions, input.sessionMinutes),
      };
    });
  };

  const routinePhases: PlannerRoutine[][] = [];
  for (let rotationIndex = 0; rotationIndex < rotationCount; rotationIndex += 1) {
    if (exerciseVariety === "standard" || rotationIndex === 0) {
      routinePhases.push(buildRotation(rotationIndex, 0));
      continue;
    }

    // Search cyclic offsets for a phase where every corresponding session
    // changes its exercise list. If no offset can do that, do not pretend that
    // a high-variety plan was created.
    let nextPhase: PlannerRoutine[] | undefined;
    for (let offset = 1; offset < candidates.length; offset += 1) {
      const candidatePhase = buildRotation(rotationIndex, offset);
      if (everySessionChangesExerciseList(candidatePhase, routinePhases[rotationIndex - 1])) {
        nextPhase = candidatePhase;
        break;
      }
    }
    if (!nextPhase) {
      return {
        plan: null,
        reason: "insufficient_variety",
        availableExerciseCount: candidates.length + selectedCardio.length,
        requiredExerciseCount,
        compatibleCardioExerciseCount: compatibleCardioCount,
      };
    }
    routinePhases.push(nextPhase);
  }
  const routines = routinePhases.flat();
  const rotationSchedule = routinePhases.map((phase, rotationIndex) => {
    const weekStart = rotationIndex * 2 + 1;
    const weekEnd = Math.min(weekStart + 1, rule.weeks);
    const slots = phase.map((routine) => routine.name.split(" ").at(-1)).join("/");
    return `Weeks ${weekStart}–${weekEnd}: ${slots}`;
  });
  return {
    plan: {
      goal: input.goal,
      exerciseVariety,
      daysPerWeek: input.daysPerWeek,
      weeklySchedule,
      timeEstimateAssumptions: `Approximate estimate: ${WARMUP_MINUTES} minutes for warm-up, ${SECONDS_PER_REP} seconds per repetition, prescribed rest between sets, and ${TRANSITION_MINUTES} minute between exercises. Actual sessions vary by pace, setup, and individual rest needs.`,
      mesocycleWeeks: rule.weeks,
      mesocycleRationale: `${rule.weeks} weeks is a practical review interval selected for this goal, not an evidence-established optimal duration or a prediction of results.`,
      weeklyStructure: `${input.daysPerWeek} ${input.daysPerWeek === 1 ? "workout" : "workouts"} per week. Weekly schedule: ${weeklySchedule.join(" · ")}. ${exerciseVariety === "high" ? `Exercise lists rotate every two weeks; sessions in each week use different exercises. ${rotationSchedule.join("; ")}.` : `The same distinct weekly routines repeat through the training block: ${routinePhases[0].map((routine) => routine.name.split(" ").at(-1)).join("/")}.`} ${sixWorkoutRecoveryNote}`.trim(),
      progression: rule.progression,
      recovery: `${input.daysPerWeek === 6 ? sixWorkoutRecoveryNote : "Use the listed rest days to support recovery."} Adjust or skip a session when you need more recovery. The planner does not adapt automatically to workout performance.`,
      routines,
    },
    reason: null,
    availableExerciseCount: candidates.length,
    requiredExerciseCount: requiredPerWorkout,
    compatibleCardioExerciseCount: compatibleCardioCount,
  };
}

export function hasHealthLimitation(flags: {
  highBloodPressure: boolean;
  heartOrCirculatoryCondition: boolean;
  otherLimitation: boolean;
}): boolean {
  return flags.highBloodPressure || flags.heartOrCirculatoryCondition || flags.otherLimitation;
}

export function equipmentContextFromProfile(profile: GymProfile, availableEquipment = profile.equipmentItems.map((item) => item.equipmentType)): PlannerEquipmentContext {
  return {
    setupType: "saved_profile",
    gymProfileId: profile.id,
    profileName: profile.name,
    availableEquipment: [...new Set(availableEquipment)] as PlannerEquipment[],
  };
}
