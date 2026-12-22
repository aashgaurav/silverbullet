import type { Exercise, GymProfile } from "./generated/api.schemas";

export type PlannerGoal =
  | "weight_loss"
  | "muscle_gain"
  | "muscle_maintenance"
  | "muscle_endurance"
  | "cardio_capacity";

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
}

export interface PlannerPlan {
  goal: PlannerGoal;
  daysPerWeek: number;
  mesocycleWeeks: number;
  mesocycleRationale: string;
  weeklyStructure: string;
  progression: string;
  recovery: string;
  routines: PlannerRoutine[];
}

export interface PlannerResult {
  plan: PlannerPlan | null;
  reason: "frequency" | "insufficient_equipment" | null;
  availableExerciseCount: number;
  requiredExerciseCount: number;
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

const scheduleNames = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

const normalize = (value: string) => value
  .toLocaleLowerCase()
  .replace(/[_-]+/g, " ")
  .replace(/[^\p{L}\p{N}+/\s]/gu, " ")
  .replace(/\s+/g, " ")
  .trim();

function equipmentMatches(exercise: Exercise, available: Set<string>) {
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

function exercisePrescription(exercise: Exercise, goal: PlannerGoal, order: number): PlannerExercise {
  const rule = goalRules[goal];
  const modality = exercise.modality ?? "strength";
  if (modality === "cardio") {
    return { exerciseId: exercise.id, exerciseName: exercise.name, sets: 1, durationSeconds: 1200, order };
  }
  if (modality === "hiit") {
    return { exerciseId: exercise.id, exerciseName: exercise.name, sets: 1, durationSeconds: 600, order };
  }
  if (modality === "timed" || modality === "yoga" || modality === "stretching") {
    return { exerciseId: exercise.id, exerciseName: exercise.name, sets: 2, durationSeconds: 30, restSeconds: 30, order };
  }
  return {
    exerciseId: exercise.id,
    exerciseName: exercise.name,
    sets: rule.sets,
    reps: rule.reps,
    restSeconds: rule.restSeconds,
    order,
  };
}

export function buildWorkoutPlan(input: {
  goal: PlannerGoal;
  daysPerWeek: number;
  equipmentContext: PlannerEquipmentContext;
  exercises: Exercise[];
}): PlannerResult {
  if (!Number.isInteger(input.daysPerWeek) || input.daysPerWeek < 1 || input.daysPerWeek > 7) {
    return { plan: null, reason: "frequency", availableExerciseCount: 0, requiredExerciseCount: 0 };
  }
  const available = new Set(input.equipmentContext.availableEquipment.map(normalize));
  const candidates = selectExercises(input.exercises, input.goal, available);
  const optionalCardio = input.goal === "weight_loss"
    ? input.exercises.filter((exercise) => equipmentMatches(exercise, available) && (exercise.modality === "cardio" || exercise.modality === "hiit"))
    : [];
  const requiredPerWorkout = goalRules[input.goal].mode === "cardio" ? 2 : 3;
  if (candidates.length < requiredPerWorkout) {
    return {
      plan: null,
      reason: "insufficient_equipment",
      availableExerciseCount: candidates.length,
      requiredExerciseCount: requiredPerWorkout,
    };
  }

  const routineNoun = input.goal === "cardio_capacity"
    ? "Cardio"
    : input.goal === "muscle_endurance"
      ? "Endurance"
      : input.goal === "weight_loss"
        ? optionalCardio.length ? "Strength + cardio" : "Strength"
        : "Full body";
  const routines = Array.from({ length: input.daysPerWeek }, (_, dayIndex) => {
    const start = (dayIndex * requiredPerWorkout) % candidates.length;
    const selected = Array.from({ length: requiredPerWorkout }, (_, index) => candidates[(start + index) % candidates.length]);
    const optionalCardioExercise = optionalCardio.length ? optionalCardio[dayIndex % optionalCardio.length] : null;
    if (optionalCardioExercise) selected.push(optionalCardioExercise);
    return {
      name: `${routineNoun} ${String.fromCharCode(65 + (dayIndex % 3))}`,
      dayOfWeek: scheduleNames[dayIndex],
      exercises: selected.map((exercise, order) => exercisePrescription(exercise, input.goal, order)),
    };
  });
  const rule = goalRules[input.goal];
  return {
    plan: {
      goal: input.goal,
      daysPerWeek: input.daysPerWeek,
      mesocycleWeeks: rule.weeks,
      mesocycleRationale: `${rule.weeks} weeks is a practical review interval selected for this goal, not an evidence-established optimal duration or a prediction of results.`,
      weeklyStructure: `${input.daysPerWeek} ${input.daysPerWeek === 1 ? "session" : "sessions"} per week, scheduled ${input.daysPerWeek <= 2 ? "as full-body sessions with recovery days between when possible" : "across the week with at least one non-training day where practical"}. ${input.goal === "weight_loss" && optionalCardio.length ? "An equipment-compatible aerobic option is included in each session." : ""} The same weekly structure repeats for ${rule.weeks} weeks.`,
      progression: rule.progression,
      recovery: "Allow recovery between demanding sessions, adjust or skip a session when you need more recovery, and keep at least one non-training day where your schedule permits. The planner does not adapt automatically to workout performance.",
      routines,
    },
    reason: null,
    availableExerciseCount: candidates.length,
    requiredExerciseCount: requiredPerWorkout,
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
