import { stringify } from "csv-stringify/sync";
import { and, asc, eq, gte, inArray, isNull, lte, or } from "drizzle-orm";
import {
  bodyMetricsTable,
  db,
  exercisesTable,
  foodsTable,
  nutritionLogsTable,
  profileTable,
  programsTable,
  routinesTable,
  workoutsTable,
} from "@workspace/db";
import { daysBetweenIsoDates, formatDateInTimezone, isValidIsoDate } from "./timezone";
import { normalizeExerciseModality, type ExerciseModality, type RoutineExercise, type WorkoutSet, type WorkoutSetup, type WorkoutSetupSegment } from "../routes/types";

export type ExportCategory =
  | "workouts"
  | "nutrition"
  | "body_metrics"
  | "exercises"
  | "programs"
  | "routines"
  | "all";

export type ExportFormat = "json" | "csv";

export class ExportValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ExportValidationError";
  }
}

const TIME_SERIES_CATEGORIES = new Set<ExportCategory>(["workouts", "nutrition", "body_metrics", "all"]);
const MAX_RANGE_DAYS = 731; // Up to two years (including a leap day)

export function validateExportDateRange(
  category: ExportCategory,
  startDateRaw: string | undefined,
  endDateRaw: string | undefined,
  profileTimezone: string,
): { start: string | null; end: string | null } {
  if (!TIME_SERIES_CATEGORIES.has(category)) {
    return { start: null, end: null };
  }

  const today = formatDateInTimezone(new Date(), profileTimezone);
  const defaultStartMs = Date.now() - 730 * 86_400_000;
  const defaultStart = formatDateInTimezone(new Date(defaultStartMs), profileTimezone);

  const start = startDateRaw?.trim() || defaultStart;
  const end = endDateRaw?.trim() || today;

  if (!isValidIsoDate(start) || !isValidIsoDate(end)) {
    throw new ExportValidationError("Invalid date format. Use YYYY-MM-DD for startDate and endDate.");
  }

  const span = daysBetweenIsoDates(start, end);
  if (span < 0) {
    throw new ExportValidationError("startDate must be on or before endDate.");
  }
  if (span > MAX_RANGE_DAYS) {
    throw new ExportValidationError("Date range cannot exceed two years (731 days).");
  }

  return { start, end };
}

function csvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (Array.isArray(value)) return value.join("|");
  return String(value);
}

export async function buildFitnessExport(params: {
  userId: string;
  category: ExportCategory;
  format: ExportFormat;
  startDate?: string;
  endDate?: string;
}): Promise<
  | { kind: "json"; filename: string; payload: Record<string, unknown> }
  | { kind: "csv"; filename: string; csv: string }
> {
  const { userId, category, format, startDate, endDate } = params;

  if (format === "csv" && category === "all") {
    throw new ExportValidationError("CSV format is supported for individual categories. Choose JSON for a full backup of all categories.");
  }

  const [profile] = await db.select().from(profileTable).where(eq(profileTable.userId, userId)).limit(1);
  const timezone = profile?.timezone || "UTC";
  const dateRange = validateExportDateRange(category, startDate, endDate, timezone);

  const exportedAt = new Date().toISOString();
  const dateStamp = formatDateInTimezone(new Date(), timezone);
  const filename = `silverbullet-${category}-${dateStamp}.${format}`;

  const include = (target: ExportCategory) => category === "all" || category === target;

  // Load user's programs map if needed for bodyMetrics or routines or programs
  const programsRows = (include("programs") || include("routines") || include("body_metrics"))
    ? await db.select().from(programsTable).where(eq(programsTable.userId, userId)).orderBy(asc(programsTable.createdAt))
    : [];
  const programNameMap = new Map(programsRows.map((p) => [p.id, p.name]));

  // Load user's accessible exercises if needed for exercises, workouts, or routines
  const exerciseRows = (include("exercises") || include("workouts") || include("routines"))
    ? await db.select().from(exercisesTable)
      .where(or(isNull(exercisesTable.userId), eq(exercisesTable.userId, userId)))
      .orderBy(asc(exercisesTable.name))
    : [];
  const exerciseMap = new Map(exerciseRows.map((e) => [e.id, e]));

  const payload: Record<string, unknown> = {
    schemaVersion: "1.0",
    exportedAt,
    timezone,
    category,
    units: {
      weight: "kg",
      length: "cm",
      distance: "km",
      duration: "seconds",
    },
    ...(TIME_SERIES_CATEGORIES.has(category) ? { dateRange } : {}),
  };

  // 1. Workouts
  if (include("workouts")) {
    const conditions = [eq(workoutsTable.userId, userId)];
    if (dateRange.start) conditions.push(gte(workoutsTable.date, dateRange.start));
    if (dateRange.end) conditions.push(lte(workoutsTable.date, dateRange.end));

    const workouts = await db.select().from(workoutsTable)
      .where(and(...conditions))
      .orderBy(asc(workoutsTable.date), asc(workoutsTable.id));

    const routineIds = [...new Set(workouts.map((w) => w.routineId).filter((id): id is number => id != null))];
    const routineMap = new Map<number, string>();
    if (routineIds.length > 0) {
      const rRows = await db.select({ id: routinesTable.id, name: routinesTable.name })
        .from(routinesTable)
        .where(and(inArray(routinesTable.id, routineIds), eq(routinesTable.userId, userId)));
      for (const r of rRows) routineMap.set(r.id, r.name);
    }

    const serializedWorkouts = workouts.map((w) => {
      const rawSets = (Array.isArray(w.sets) ? w.sets : []) as WorkoutSet[];
      const sets = rawSets.map((s) => {
        const ex = exerciseMap.get(s.exerciseId);
        const modality: ExerciseModality = s.modality
          ? normalizeExerciseModality(s.modality)
          : (ex?.category.toLowerCase() === "cardio" && ex.modality === "strength"
            ? "cardio"
            : normalizeExerciseModality(ex?.modality));
        return {
          exerciseId: s.exerciseId,
          exerciseName: s.exerciseName ?? ex?.name ?? null,
          setNumber: s.setNumber,
          reps: s.reps ?? null,
          weight: s.weight ?? null,
          rpe: s.rpe ?? null,
          completed: s.completed ?? true,
          modality,
          durationSeconds: s.durationSeconds ?? null,
          distanceKm: s.distanceKm ?? null,
          ...(s.setupSegmentId ? { setupSegmentId: s.setupSegmentId } : {}),
        };
      });
      return {
        id: w.id,
        routineId: w.routineId ?? null,
        routineName: w.routineId ? (routineMap.get(w.routineId) ?? null) : null,
        gymProfileId: w.gymProfileId ?? null,
        gymProfileName: w.gymProfileName ?? null,
        date: w.date,
        durationMinutes: w.durationMinutes ?? null,
        notes: w.notes ?? null,
        setup: (w.setup as WorkoutSetup | null) ?? null,
        setupSegments: (w.setupSegments as WorkoutSetupSegment[] | null) ?? undefined,
        sets,
        totalVolume: w.totalVolume ?? 0,
        createdAt: w.createdAt.toISOString(),
      };
    });

    payload.workouts = serializedWorkouts;

    if (format === "csv") {
      const headers = [
        "workout_id", "date", "routine_id", "routine_name", "gym_profile_id", "gym_profile_name", "duration_minutes", "total_volume_kg",
        "workout_notes", "setup", "setup_segments", "setup_segment_id", "set_order", "exercise_id", "exercise_name", "modality", "set_number",
        "reps", "weight_kg", "rpe", "duration_seconds", "distance_km", "completed", "created_at",
      ];
      const csvRows: string[][] = [];
      for (const w of serializedWorkouts) {
        if (w.sets.length === 0) {
          csvRows.push([
            csvCell(w.id), csvCell(w.date), csvCell(w.routineId), csvCell(w.routineName),
            csvCell(w.gymProfileId), csvCell(w.gymProfileName),
            csvCell(w.durationMinutes), csvCell(w.totalVolume), csvCell(w.notes), csvCell(w.setup ? JSON.stringify(w.setup) : ""), csvCell(w.setupSegments ? JSON.stringify(w.setupSegments) : ""),
            "", "", "", "", "", "", "", "", "", "", "", "", csvCell(w.createdAt),
          ]);
        } else {
          w.sets.forEach((s, idx) => {
            csvRows.push([
              csvCell(w.id), csvCell(w.date), csvCell(w.routineId), csvCell(w.routineName),
              csvCell(w.gymProfileId), csvCell(w.gymProfileName),
              csvCell(w.durationMinutes), csvCell(w.totalVolume), csvCell(w.notes), csvCell(w.setup ? JSON.stringify(w.setup) : ""), csvCell(w.setupSegments ? JSON.stringify(w.setupSegments) : ""),
              csvCell(s.setupSegmentId), csvCell(idx + 1), csvCell(s.exerciseId), csvCell(s.exerciseName), csvCell(s.modality),
              csvCell(s.setNumber), csvCell(s.reps), csvCell(s.weight), csvCell(s.rpe),
              csvCell(s.durationSeconds), csvCell(s.distanceKm), csvCell(s.completed), csvCell(w.createdAt),
            ]);
          });
        }
      }
      return { kind: "csv", filename, csv: stringify([headers, ...csvRows]) };
    }
  }

  // 2. Nutrition
  if (include("nutrition")) {
    const conditions = [eq(nutritionLogsTable.userId, userId)];
    if (dateRange.start) conditions.push(gte(nutritionLogsTable.date, dateRange.start));
    if (dateRange.end) conditions.push(lte(nutritionLogsTable.date, dateRange.end));

    const logs = await db.select({ log: nutritionLogsTable, food: foodsTable })
      .from(nutritionLogsTable)
      .innerJoin(foodsTable, eq(nutritionLogsTable.foodId, foodsTable.id))
      .where(and(...conditions))
      .orderBy(asc(nutritionLogsTable.date), asc(nutritionLogsTable.createdAt));

    const serializedNutrition = logs.map(({ log, food }) => ({
      id: log.id,
      date: log.date,
      meal: log.meal,
      servings: log.servings,
      foodId: food.id,
      foodName: food.name,
      brand: food.brand ?? null,
      servingSize: food.servingSize,
      servingUnit: food.servingUnit,
      caloriesPerServing: food.calories,
      proteinPerServing: food.protein,
      carbsPerServing: food.carbs,
      fatPerServing: food.fat,
      fiberPerServing: food.fiber ?? null,
      isCustomFood: food.isCustom,
      calories: food.calories * log.servings,
      protein: food.protein * log.servings,
      carbs: food.carbs * log.servings,
      fat: food.fat * log.servings,
      createdAt: log.createdAt.toISOString(),
    }));

    payload.nutrition = serializedNutrition;

    if (format === "csv") {
      const headers = [
        "log_id", "date", "meal", "servings", "food_id", "food_name", "brand",
        "serving_size", "serving_unit", "calories_per_serving", "protein_per_serving_g",
        "carbs_per_serving_g", "fat_per_serving_g", "fiber_per_serving_g", "is_custom_food",
        "total_calories", "total_protein_g", "total_carbs_g", "total_fat_g", "created_at",
      ];
      const csvRows = serializedNutrition.map((n) => [
        csvCell(n.id), csvCell(n.date), csvCell(n.meal), csvCell(n.servings),
        csvCell(n.foodId), csvCell(n.foodName), csvCell(n.brand),
        csvCell(n.servingSize), csvCell(n.servingUnit), csvCell(n.caloriesPerServing),
        csvCell(n.proteinPerServing), csvCell(n.carbsPerServing), csvCell(n.fatPerServing),
        csvCell(n.fiberPerServing), csvCell(n.isCustomFood),
        csvCell(n.calories), csvCell(n.protein), csvCell(n.carbs), csvCell(n.fat),
        csvCell(n.createdAt),
      ]);
      return { kind: "csv", filename, csv: stringify([headers, ...csvRows]) };
    }
  }

  // 3. Body metrics
  if (include("body_metrics")) {
    const conditions = [eq(bodyMetricsTable.userId, userId)];
    if (dateRange.start) conditions.push(gte(bodyMetricsTable.date, dateRange.start));
    if (dateRange.end) conditions.push(lte(bodyMetricsTable.date, dateRange.end));

    const metrics = await db.select().from(bodyMetricsTable)
      .where(and(...conditions))
      .orderBy(asc(bodyMetricsTable.date), asc(bodyMetricsTable.id));

    const serializedMetrics = metrics.map((m) => ({
      id: m.id,
      date: m.date,
      programId: m.programId ?? null,
      programName: m.programId ? (programNameMap.get(m.programId) ?? null) : null,
      weight: m.weight ?? null,
      bodyFat: m.bodyFat ?? null,
      chest: m.chest ?? null,
      neck: m.neck ?? null,
      waist: m.waist ?? null,
      hips: m.hips ?? null,
      shoulders: m.shoulders ?? null,
      leftBiceps: m.leftBiceps ?? null,
      rightBiceps: m.rightBiceps ?? null,
      leftTriceps: m.leftTriceps ?? null,
      rightTriceps: m.rightTriceps ?? null,
      leftForearm: m.leftForearm ?? null,
      rightForearm: m.rightForearm ?? null,
      leftThigh: m.leftThigh ?? null,
      rightThigh: m.rightThigh ?? null,
      leftCalf: m.leftCalf ?? null,
      rightCalf: m.rightCalf ?? null,
      notes: m.notes ?? null,
      createdAt: m.createdAt.toISOString(),
    }));

    payload.bodyMetrics = serializedMetrics;

    if (format === "csv") {
      const headers = [
        "id", "date", "program_id", "program_name", "weight_kg", "body_fat_pct",
        "chest_cm", "neck_cm", "waist_cm", "hips_cm", "shoulders_cm",
        "left_biceps_cm", "right_biceps_cm", "left_triceps_cm", "right_triceps_cm",
        "left_forearm_cm", "right_forearm_cm",
        "left_thigh_cm", "right_thigh_cm", "left_calf_cm", "right_calf_cm",
        "notes", "created_at",
      ];
      const csvRows = serializedMetrics.map((m) => [
        csvCell(m.id), csvCell(m.date), csvCell(m.programId), csvCell(m.programName),
        csvCell(m.weight), csvCell(m.bodyFat), csvCell(m.chest), csvCell(m.neck),
        csvCell(m.waist), csvCell(m.hips), csvCell(m.shoulders),
        csvCell(m.leftBiceps), csvCell(m.rightBiceps), csvCell(m.leftTriceps), csvCell(m.rightTriceps),
        csvCell(m.leftForearm), csvCell(m.rightForearm),
        csvCell(m.leftThigh), csvCell(m.rightThigh), csvCell(m.leftCalf), csvCell(m.rightCalf),
        csvCell(m.notes), csvCell(m.createdAt),
      ]);
      return { kind: "csv", filename, csv: stringify([headers, ...csvRows]) };
    }
  }

  // 4. Exercises (full catalog accessible to user: shared + custom)
  if (include("exercises")) {
    const serializedExercises = exerciseRows.map((e) => ({
      id: e.id,
      name: e.name,
      muscleGroup: e.muscleGroup,
      targetMuscleGroup: e.targetMuscleGroup ?? null,
      category: e.category,
      primaryExerciseClassification: e.primaryExerciseClassification ?? null,
      difficultyLevel: e.difficultyLevel ?? null,
      modality: e.category.toLowerCase() === "cardio" && e.modality === "strength" ? "cardio" : normalizeExerciseModality(e.modality),
      secondaryMuscles: e.secondaryMuscles ?? [],
      equipment: e.equipment ?? null,
      primaryEquipment: e.primaryEquipment ?? null,
      notes: e.notes ?? null,
      videoUrl: e.videoUrl ?? null,
      isCustom: e.isCustom,
    }));

    payload.exercises = serializedExercises;

    if (format === "csv") {
      const headers = [
        "id", "name", "muscle_group", "target_muscle_group", "category",
        "primary_exercise_classification", "difficulty_level", "modality",
        "secondary_muscles", "equipment", "primary_equipment", "notes", "video_url", "is_custom",
      ];
      const csvRows = serializedExercises.map((e) => [
        csvCell(e.id), csvCell(e.name), csvCell(e.muscleGroup), csvCell(e.targetMuscleGroup),
        csvCell(e.category), csvCell(e.primaryExerciseClassification), csvCell(e.difficultyLevel),
        csvCell(e.modality), csvCell(e.secondaryMuscles), csvCell(e.equipment),
        csvCell(e.primaryEquipment), csvCell(e.notes), csvCell(e.videoUrl), csvCell(e.isCustom),
      ]);
      return { kind: "csv", filename, csv: stringify([headers, ...csvRows]) };
    }
  }

  // 5. Programs (full user programs)
  if (include("programs")) {
    const allUserRoutines = await db.select({ programId: routinesTable.programId })
      .from(routinesTable)
      .where(eq(routinesTable.userId, userId));
    const routineCounts = new Map<number, number>();
    for (const r of allUserRoutines) {
      if (r.programId != null) routineCounts.set(r.programId, (routineCounts.get(r.programId) ?? 0) + 1);
    }

    const serializedPrograms = programsRows.map((p) => ({
      id: p.id,
      name: p.name,
      description: p.description ?? null,
      daysPerWeek: p.daysPerWeek,
      isActive: p.isActive,
      goal: p.goal ?? null,
      mesocycleWeeks: p.mesocycleWeeks ?? null,
      exerciseVariety: p.exerciseVariety ?? null,
      sessionMinutes: p.sessionMinutes ?? null,
      equipmentContext: p.equipmentContext ?? null,
      routineCount: routineCounts.get(p.id) ?? 0,
      createdAt: p.createdAt.toISOString(),
    }));

    payload.programs = serializedPrograms;

    if (format === "csv") {
      const headers = ["id", "name", "description", "days_per_week", "is_active", "goal", "mesocycle_weeks", "exercise_variety", "session_minutes", "equipment_context", "routine_count", "created_at"];
      const csvRows = serializedPrograms.map((p) => [
        csvCell(p.id), csvCell(p.name), csvCell(p.description), csvCell(p.daysPerWeek),
        csvCell(p.isActive), csvCell(p.goal), csvCell(p.mesocycleWeeks),
        csvCell(p.exerciseVariety), csvCell(p.sessionMinutes),
        csvCell(p.equipmentContext ? JSON.stringify(p.equipmentContext) : ""),
        csvCell(p.routineCount), csvCell(p.createdAt),
      ]);
      return { kind: "csv", filename, csv: stringify([headers, ...csvRows]) };
    }
  }

  // 6. Routines (full user routines with preserved exercise order and prescriptions)
  if (include("routines")) {
    const routinesRows = await db.select().from(routinesTable)
      .where(eq(routinesTable.userId, userId))
      .orderBy(asc(routinesTable.createdAt), asc(routinesTable.id));

    const serializedRoutines = routinesRows.map((r) => {
      const rawExercises = Array.isArray(r.exercises) ? (r.exercises as Record<string, unknown>[]) : [];
      const ordered: RoutineExercise[] = rawExercises
        .filter((item): item is Record<string, unknown> => typeof item === "object" && item !== null)
        .map((item, idx) => {
          const exerciseId = Number(item.exerciseId);
          const ex = exerciseMap.get(exerciseId);
          const order = Number.isInteger(Number(item.order)) && Number(item.order) >= 0 ? Number(item.order) : idx;
          return {
            exerciseId,
            exerciseName: ex?.name ?? (typeof item.exerciseName === "string" ? item.exerciseName : `Exercise ${exerciseId}`),
            sets: Number.isInteger(Number(item.sets)) && Number(item.sets) > 0 ? Number(item.sets) : 3,
            reps: item.reps == null ? null : String(item.reps),
            weight: item.weight == null || item.weight === "" ? null : Number(item.weight),
            restSeconds: item.restSeconds == null || item.restSeconds === "" ? null : Number(item.restSeconds),
            durationSeconds: item.durationSeconds == null || item.durationSeconds === "" ? null : Number(item.durationSeconds),
            distanceKm: item.distanceKm == null || item.distanceKm === "" ? null : Number(item.distanceKm),
            notes: typeof item.notes === "string" ? item.notes : null,
            order,
          };
        })
        .sort((a, b) => a.order - b.order);

      return {
        id: r.id,
        programId: r.programId ?? null,
        programName: r.programId ? (programNameMap.get(r.programId) ?? null) : null,
        name: r.name,
        dayOfWeek: r.dayOfWeek ?? null,
        exercises: ordered,
        createdAt: r.createdAt.toISOString(),
      };
    });

    payload.routines = serializedRoutines;

    if (format === "csv") {
      const headers = [
        "routine_id", "program_id", "program_name", "routine_name", "day_of_week",
        "exercise_order", "exercise_id", "exercise_name", "sets", "reps", "weight_kg",
        "rest_seconds", "duration_seconds", "distance_km", "notes", "created_at",
      ];
      const csvRows: string[][] = [];
      for (const r of serializedRoutines) {
        if (r.exercises.length === 0) {
          csvRows.push([
            csvCell(r.id), csvCell(r.programId), csvCell(r.programName), csvCell(r.name),
            csvCell(r.dayOfWeek), "", "", "", "", "", "", "", "", "", "", csvCell(r.createdAt),
          ]);
        } else {
          for (const ex of r.exercises) {
            csvRows.push([
              csvCell(r.id), csvCell(r.programId), csvCell(r.programName), csvCell(r.name),
              csvCell(r.dayOfWeek), csvCell(ex.order), csvCell(ex.exerciseId), csvCell(ex.exerciseName),
              csvCell(ex.sets), csvCell(ex.reps), csvCell(ex.weight), csvCell(ex.restSeconds),
              csvCell(ex.durationSeconds), csvCell(ex.distanceKm), csvCell(ex.notes), csvCell(r.createdAt),
            ]);
          }
        }
      }
      return { kind: "csv", filename, csv: stringify([headers, ...csvRows]) };
    }
  }

  return { kind: "json", filename, payload };
}
