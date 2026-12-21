import { Router, type IRouter } from "express";
import { and, eq, inArray, isNull, or } from "drizzle-orm";
import { db, exercisesTable, profileTable, workoutsTable } from "@workspace/db";
import {
  CommitWorkoutImportBody,
  CommitWorkoutImportResponse,
  ExportFitnessDataQueryParams,
  ExportFitnessDataResponse,
  PreviewWorkoutImportBody,
  PreviewWorkoutImportResponse,
} from "@workspace/api-zod";
import { isValidIanaTimezone } from "../lib/timezone";
import {
  attachDuplicateWarnings,
  matchImportedExercises,
  parseWorkoutImportCsv,
  type LibraryExercise,
} from "../lib/workout-importer";
import {
  buildFitnessExport,
  ExportValidationError,
  type ExportCategory,
  type ExportFormat,
} from "../lib/data-export";
import { normalizeExerciseModality, type ExerciseModality, type WorkoutSet } from "./types";

const router: IRouter = Router();

async function getUserTimezone(userId: string, overrideTz?: string): Promise<string> {
  if (overrideTz !== undefined) {
    if (!isValidIanaTimezone(overrideTz)) {
      throw new Error("Invalid IANA timezone. Choose a valid timezone such as Asia/Kolkata or America/New_York.");
    }
    return overrideTz.trim();
  }
  const [profile] = await db.select({ timezone: profileTable.timezone })
    .from(profileTable)
    .where(eq(profileTable.userId, userId))
    .limit(1);
  return profile?.timezone && isValidIanaTimezone(profile.timezone) ? profile.timezone : "UTC";
}

async function getAccessibleExercises(userId: string): Promise<LibraryExercise[]> {
  const rows = await db.select({
    id: exercisesTable.id,
    name: exercisesTable.name,
    muscleGroup: exercisesTable.muscleGroup,
    category: exercisesTable.category,
    modality: exercisesTable.modality,
    equipment: exercisesTable.equipment,
  }).from(exercisesTable).where(
    or(isNull(exercisesTable.userId), eq(exercisesTable.userId, userId)),
  );

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    muscleGroup: row.muscleGroup,
    category: row.category,
    modality: row.category.toLowerCase() === "cardio" && row.modality === "strength"
      ? "cardio"
      : normalizeExerciseModality(row.modality),
    equipment: row.equipment ?? null,
  }));
}

async function getExistingWorkoutSignatures(userId: string) {
  const rows = await db.select({
    date: workoutsTable.date,
    durationMinutes: workoutsTable.durationMinutes,
    notes: workoutsTable.notes,
    sets: workoutsTable.sets,
    totalVolume: workoutsTable.totalVolume,
  }).from(workoutsTable).where(eq(workoutsTable.userId, userId));

  return rows.map((row) => ({
    date: row.date,
    durationMinutes: row.durationMinutes ?? null,
    notes: row.notes ?? null,
    setCount: Array.isArray(row.sets) ? row.sets.length : 0,
    totalVolume: row.totalVolume ?? 0,
  }));
}

router.post("/data/import/preview", async (req, res): Promise<void> => {
  const parsed = PreviewWorkoutImportBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const userId = req.appUser!.clerkUserId;
  let effectiveTimezone: string;
  try {
    effectiveTimezone = await getUserTimezone(userId, parsed.data.timezone);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : "Invalid timezone" });
    return;
  }

  let importResult;
  try {
    importResult = parseWorkoutImportCsv(parsed.data.source, parsed.data.csvContent, effectiveTimezone);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : "Could not parse workout CSV" });
    return;
  }

  const [library, existingWorkouts] = await Promise.all([
    getAccessibleExercises(userId),
    getExistingWorkoutSignatures(userId),
  ]);

  attachDuplicateWarnings(importResult.sessions, existingWorkouts);
  const exerciseMatches = matchImportedExercises(importResult.sessions, library);

  const dates = importResult.sessions.map((s) => s.date).sort();
  const setCount = importResult.sessions.reduce((sum, s) => sum + s.sets.length, 0);
  const matchedExerciseCount = exerciseMatches.filter((m) => m.status === "matched").length;
  const needsResolutionCount = exerciseMatches.length - matchedExerciseCount;
  const duplicateWarningCount = importResult.sessions.filter((s) => s.duplicateWarning !== null).length;

  const responsePayload = {
    source: importResult.source,
    effectiveTimezone,
    fieldMappings: importResult.fieldMappings,
    summary: {
      totalRows: importResult.totalRows,
      sessionCount: importResult.sessions.length,
      setCount,
      matchedExerciseCount,
      needsResolutionCount,
      duplicateWarningCount,
      dateRange: {
        start: dates[0] ?? null,
        end: dates.at(-1) ?? null,
      },
    },
    exerciseMatches,
    sessions: importResult.sessions,
    warnings: importResult.warnings,
  };

  res.json(PreviewWorkoutImportResponse.parse(responsePayload));
});

router.post("/data/import/commit", async (req, res): Promise<void> => {
  const parsed = CommitWorkoutImportBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const userId = req.appUser!.clerkUserId;
  let effectiveTimezone: string;
  try {
    effectiveTimezone = await getUserTimezone(userId, parsed.data.timezone);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : "Invalid timezone" });
    return;
  }

  let importResult;
  try {
    importResult = parseWorkoutImportCsv(parsed.data.source, parsed.data.csvContent, effectiveTimezone);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : "Could not parse workout CSV" });
    return;
  }

  if (importResult.sessions.length === 0) {
    res.status(400).json({ error: "No valid workout sessions were found to import." });
    return;
  }

  const existingWorkouts = await getExistingWorkoutSignatures(userId);
  attachDuplicateWarnings(importResult.sessions, existingWorkouts);

  const skipDuplicates = parsed.data.skipDuplicates === true;
  const sessionsToImport = skipDuplicates
    ? importResult.sessions.filter((s) => s.duplicateWarning === null)
    : importResult.sessions;
  const skippedDuplicatesCount = importResult.sessions.length - sessionsToImport.length;

  // Verify every exercise used in sessionsToImport has a valid mapping or complete newExercise spec
  const requiredExerciseNames = new Set<string>();
  for (const session of sessionsToImport) {
    for (const set of session.sets) requiredExerciseNames.add(set.sourceExerciseName);
  }

  const resolutionBySource = new Map(parsed.data.exerciseMappings.map((m) => [m.sourceName, m]));
  const mapTargetIds = new Set<number>();

  for (const sourceName of requiredExerciseNames) {
    const resolution = resolutionBySource.get(sourceName);
    if (!resolution) {
      res.status(400).json({ error: `Missing exercise mapping for "${sourceName}". Resolve every exercise before importing.` });
      return;
    }
    if (resolution.action === "map") {
      if (!resolution.targetExerciseId || !Number.isInteger(resolution.targetExerciseId)) {
        res.status(400).json({ error: `Exercise "${sourceName}" must select a valid SilverBullet exercise.` });
        return;
      }
      mapTargetIds.add(resolution.targetExerciseId);
    } else if (resolution.action === "create") {
      const ex = resolution.newExercise;
      if (!ex || !ex.name.trim() || !ex.muscleGroup.trim() || !ex.category.trim()) {
        res.status(400).json({ error: `Custom exercise for "${sourceName}" is missing required details (name, muscle group, and category).` });
        return;
      }
    }
  }

  // Verify all mapped targetExerciseIds belong to user or shared library
  const accessibleMapped = mapTargetIds.size > 0
    ? await db.select({
        id: exercisesTable.id,
        name: exercisesTable.name,
        category: exercisesTable.category,
        modality: exercisesTable.modality,
      }).from(exercisesTable).where(and(
        inArray(exercisesTable.id, [...mapTargetIds]),
        or(isNull(exercisesTable.userId), eq(exercisesTable.userId, userId)),
      ))
    : [];

  if (accessibleMapped.length !== mapTargetIds.size) {
    res.status(400).json({ error: "One or more mapped exercises are not accessible to your account." });
    return;
  }

  const resolvedExerciseInfo = new Map<string, { id: number; name: string; modality: ExerciseModality }>();
  const mappedById = new Map(accessibleMapped.map((ex) => [ex.id, ex]));

  const commitResult = await db.transaction(async (tx) => {
    const createdExerciseIds: number[] = [];

    for (const sourceName of requiredExerciseNames) {
      const resolution = resolutionBySource.get(sourceName)!;
      if (resolution.action === "map") {
        const target = mappedById.get(resolution.targetExerciseId!)!;
        const modality = target.category.toLowerCase() === "cardio" && target.modality === "strength"
          ? "cardio"
          : normalizeExerciseModality(target.modality);
        resolvedExerciseInfo.set(sourceName, { id: target.id, name: target.name, modality });
      } else {
        const ex = resolution.newExercise!;
        const modality = normalizeExerciseModality(ex.modality ?? (ex.category.toLowerCase() === "cardio" ? "cardio" : "strength"));
        const [created] = await tx.insert(exercisesTable).values({
          userId,
          name: ex.name.trim(),
          muscleGroup: ex.muscleGroup.trim(),
          targetMuscleGroup: ex.targetMuscleGroup ?? null,
          category: ex.category.trim(),
          primaryExerciseClassification: ex.primaryExerciseClassification ?? null,
          difficultyLevel: ex.difficultyLevel ?? null,
          modality,
          secondaryMuscles: ex.secondaryMuscles ?? [],
          equipment: ex.equipment ?? null,
          primaryEquipment: ex.primaryEquipment ?? null,
          notes: ex.notes ?? null,
          videoUrl: ex.videoUrl ?? null,
          isCustom: true,
        }).returning();
        createdExerciseIds.push(created.id);
        resolvedExerciseInfo.set(sourceName, { id: created.id, name: created.name, modality });
      }
    }

    const workoutIds: number[] = [];
    let importedSetsCount = 0;

    for (const session of sessionsToImport) {
      const sets: WorkoutSet[] = session.sets.map((s) => {
        const info = resolvedExerciseInfo.get(s.sourceExerciseName)!;
        return {
          exerciseId: info.id,
          exerciseName: info.name,
          setNumber: s.setNumber,
          reps: s.reps,
          weight: s.weight,
          rpe: s.rpe,
          completed: true,
          modality: info.modality,
          durationSeconds: s.durationSeconds,
          distanceKm: s.distanceKm,
        };
      });
      const totalVolume = sets.reduce((acc, s) => acc + (s.reps ?? 0) * (s.weight ?? 0), 0);

      const [createdWorkout] = await tx.insert(workoutsTable).values({
        userId,
        routineId: null,
        date: session.date,
        durationMinutes: session.durationMinutes,
        notes: session.notes,
        sets: sets as unknown[],
        totalVolume,
      }).returning();

      workoutIds.push(createdWorkout.id);
      importedSetsCount += sets.length;
    }

    return {
      importedWorkoutsCount: workoutIds.length,
      importedSetsCount,
      createdExercisesCount: createdExerciseIds.length,
      skippedDuplicatesCount,
      workoutIds,
      createdExerciseIds,
    };
  });

  req.log.info(
    {
      source: parsed.data.source,
      importedWorkoutsCount: commitResult.importedWorkoutsCount,
      createdExercisesCount: commitResult.createdExercisesCount,
      skippedDuplicatesCount: commitResult.skippedDuplicatesCount,
    },
    "Committed workout import",
  );

  res.status(201).json(CommitWorkoutImportResponse.parse(commitResult));
});

router.get("/data/export", async (req, res): Promise<void> => {
  const query = ExportFitnessDataQueryParams.safeParse(req.query);
  if (!query.success) {
    res.status(400).json({ error: query.error.message });
    return;
  }

  const category = query.data.category as ExportCategory;
  const format = (query.data.format ?? "json") as ExportFormat;

  let result;
  try {
    result = await buildFitnessExport({
      userId: req.appUser!.clerkUserId,
      category,
      format,
      startDate: query.data.startDate,
      endDate: query.data.endDate,
    });
  } catch (err) {
    if (err instanceof ExportValidationError) {
      res.status(400).json({ error: err.message });
      return;
    }
    throw err;
  }

  if (result.kind === "csv") {
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${result.filename}"`);
    res.status(200).send(result.csv);
    return;
  }

  res.setHeader("Content-Disposition", `attachment; filename="${result.filename}"`);
  res.json(ExportFitnessDataResponse.parse(result.payload));
});

export default router;
