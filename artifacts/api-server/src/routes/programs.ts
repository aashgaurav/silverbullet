import { Router, type IRouter } from "express";
import { and, eq, inArray, count, isNull, or } from "drizzle-orm";
import { db, exercisesTable, programsTable, routinesTable } from "@workspace/db";
import {
  CreateProgramBody,
  UpdateProgramBody,
  GetProgramParams,
  UpdateProgramParams,
  DeleteProgramParams,
  ListProgramsResponse,
  GetProgramResponse,
  UpdateProgramResponse,
  CreateRoutineBody,
  UpdateRoutineBody,
  GetRoutineParams,
  UpdateRoutineParams,
  DeleteRoutineParams,
  ListRoutinesQueryParams,
  ListRoutinesResponse,
  GetRoutineResponse,
  UpdateRoutineResponse,
} from "@workspace/api-zod";
import type { RoutineExercise } from "./types";

const router: IRouter = Router();

async function normalizeRoutineExercises<T extends { exercises: unknown }>(routines: T[], userId: string) {
  const exerciseItems = routines.flatMap((routine) => Array.isArray(routine.exercises) ? routine.exercises : [])
    .filter((item): item is Record<string, unknown> => typeof item === "object" && item !== null);
  const exerciseIds = [...new Set(exerciseItems
    .map((item) => Number(item.exerciseId))
    .filter((id) => Number.isInteger(id) && id > 0))];
  const exercises = exerciseIds.length
    ? await db.select({ id: exercisesTable.id, name: exercisesTable.name })
      .from(exercisesTable)
      .where(and(
        inArray(exercisesTable.id, exerciseIds),
        or(isNull(exercisesTable.userId), eq(exercisesTable.userId, userId)),
      ))
    : [];
  const exerciseNames = new Map(exercises.map((exercise) => [exercise.id, exercise.name]));

  return routines.map((routine) => ({
    ...routine,
    exercises: (Array.isArray(routine.exercises) ? routine.exercises : []).flatMap((item, index): RoutineExercise[] => {
      if (typeof item !== "object" || item === null) return [];
      const stored = item as Record<string, unknown>;
      const exerciseId = Number(stored.exerciseId);
      if (!Number.isInteger(exerciseId) || exerciseId <= 0) return [];
      const sets = Number(stored.sets);
      const order = Number(stored.order);
      const weight = stored.weight == null || stored.weight === "" ? null : Number(stored.weight);
      const restSeconds = stored.restSeconds == null || stored.restSeconds === "" ? null : Number(stored.restSeconds);
      const durationSeconds = stored.durationSeconds == null || stored.durationSeconds === "" ? null : Number(stored.durationSeconds);
      const distanceKm = stored.distanceKm == null || stored.distanceKm === "" ? null : Number(stored.distanceKm);
      return [{
        exerciseId,
        exerciseName: exerciseNames.get(exerciseId)
          ?? (typeof stored.exerciseName === "string" && stored.exerciseName.trim() ? stored.exerciseName : `Exercise ${exerciseId}`),
        sets: Number.isInteger(sets) && sets > 0 ? sets : 3,
        reps: stored.reps == null ? null : String(stored.reps),
        weight: weight !== null && Number.isFinite(weight) ? weight : null,
        restSeconds: restSeconds !== null && Number.isInteger(restSeconds) && restSeconds >= 0 ? restSeconds : null,
        durationSeconds: durationSeconds !== null && Number.isInteger(durationSeconds) && durationSeconds >= 0 ? durationSeconds : null,
        distanceKm: distanceKm !== null && Number.isFinite(distanceKm) && distanceKm >= 0 ? distanceKm : null,
        notes: typeof stored.notes === "string" ? stored.notes : null,
        order: Number.isInteger(order) && order >= 0 ? order : index,
      }];
    }),
  }));
}

router.get("/programs", async (req, res): Promise<void> => {
  const userId = req.appUser!.clerkUserId;
  const programs = await db.select().from(programsTable)
    .where(eq(programsTable.userId, userId)).orderBy(programsTable.createdAt);
  const routineCounts = await db.select({ programId: routinesTable.programId, count: count() }).from(routinesTable)
    .where(eq(routinesTable.userId, userId)).groupBy(routinesTable.programId);

  const countMap = new Map(routineCounts.map(r => [r.programId, Number(r.count)]));

  res.json(ListProgramsResponse.parse(programs.map(p => ({
    id: p.id,
    name: p.name,
    description: p.description ?? null,
    daysPerWeek: p.daysPerWeek,
    isActive: p.isActive,
    routineCount: countMap.get(p.id) ?? 0,
    createdAt: p.createdAt.toISOString(),
  }))));
});

router.post("/programs", async (req, res): Promise<void> => {
  const parsed = CreateProgramBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [program] = await db.insert(programsTable).values({
    userId: req.appUser!.clerkUserId,
    name: parsed.data.name,
    description: parsed.data.description ?? null,
    daysPerWeek: parsed.data.daysPerWeek,
    isActive: parsed.data.isActive ?? false,
  }).returning();

  res.status(201).json(GetProgramResponse.parse({
    ...program,
    description: program.description ?? null,
    createdAt: program.createdAt.toISOString(),
    routineCount: 0,
  }));
});

router.get("/programs/:id", async (req, res): Promise<void> => {
  const params = GetProgramParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const userId = req.appUser!.clerkUserId;
  const [program] = await db.select().from(programsTable).where(and(
    eq(programsTable.id, params.data.id),
    eq(programsTable.userId, userId),
  ));
  if (!program) {
    res.status(404).json({ error: "Program not found" });
    return;
  }

  const routines = await db.select().from(routinesTable).where(and(
    eq(routinesTable.programId, params.data.id),
    eq(routinesTable.userId, userId),
  ));

  res.json(GetProgramResponse.parse({
    ...program,
    description: program.description ?? null,
    createdAt: program.createdAt.toISOString(),
    routineCount: routines.length,
  }));
});

router.patch("/programs/:id", async (req, res): Promise<void> => {
  const params = UpdateProgramParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const parsed = UpdateProgramBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const updateData: Record<string, unknown> = {};
  if (parsed.data.name !== undefined) updateData.name = parsed.data.name;
  if (parsed.data.description !== undefined) updateData.description = parsed.data.description;
  if (parsed.data.daysPerWeek !== undefined) updateData.daysPerWeek = parsed.data.daysPerWeek;
  if (parsed.data.isActive !== undefined) updateData.isActive = parsed.data.isActive;

  const userId = req.appUser!.clerkUserId;
  const [program] = await db.transaction(async (tx) => {
    if (parsed.data.isActive === true) {
      await tx.update(programsTable).set({ isActive: false }).where(eq(programsTable.userId, userId));
    }
    return tx.update(programsTable).set(updateData).where(and(
      eq(programsTable.id, params.data.id),
      eq(programsTable.userId, userId),
    )).returning();
  });
  if (!program) {
    res.status(404).json({ error: "Program not found" });
    return;
  }

  const routines = await db.select().from(routinesTable).where(and(
    eq(routinesTable.programId, params.data.id),
    eq(routinesTable.userId, userId),
  ));

  res.json(UpdateProgramResponse.parse({
    ...program,
    description: program.description ?? null,
    createdAt: program.createdAt.toISOString(),
    routineCount: routines.length,
  }));
});

router.delete("/programs/:id", async (req, res): Promise<void> => {
  const params = DeleteProgramParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [program] = await db.delete(programsTable).where(and(
    eq(programsTable.id, params.data.id),
    eq(programsTable.userId, req.appUser!.clerkUserId),
  )).returning();
  if (!program) {
    res.status(404).json({ error: "Program not found" });
    return;
  }

  res.sendStatus(204);
});

// Routines
router.get("/routines", async (req, res): Promise<void> => {
  const query = ListRoutinesQueryParams.safeParse(req.query);
  if (!query.success) {
    res.status(400).json({ error: query.error.message });
    return;
  }

  let q = db.select().from(routinesTable).where(eq(routinesTable.userId, req.appUser!.clerkUserId)).$dynamic();
  if (query.data.programId) {
    q = q.where(eq(routinesTable.programId, query.data.programId));
  }

  const routines = await q.orderBy(routinesTable.createdAt);

  const normalizedRoutines = await normalizeRoutineExercises(routines, req.appUser!.clerkUserId);
  res.json(ListRoutinesResponse.parse(normalizedRoutines.map(r => ({
    id: r.id,
    programId: r.programId ?? null,
    name: r.name,
    dayOfWeek: r.dayOfWeek ?? null,
    exercises: r.exercises,
    createdAt: r.createdAt.toISOString(),
  }))));
});

router.post("/routines", async (req, res): Promise<void> => {
  const parsed = CreateRoutineBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const userId = req.appUser!.clerkUserId;
  if (parsed.data.programId != null) {
    const [program] = await db.select({ id: programsTable.id }).from(programsTable).where(and(
      eq(programsTable.id, parsed.data.programId),
      eq(programsTable.userId, userId),
    ));
    if (!program) {
      res.status(404).json({ error: "Program not found" });
      return;
    }
  }

  const exerciseIds = [...new Set((parsed.data.exercises ?? []).map((exercise) => exercise.exerciseId))];
  if (exerciseIds.length) {
    const available = await db.select({ id: exercisesTable.id }).from(exercisesTable).where(and(
      inArray(exercisesTable.id, exerciseIds),
      or(isNull(exercisesTable.userId), eq(exercisesTable.userId, userId)),
    ));
    if (available.length !== exerciseIds.length) {
      res.status(400).json({ error: "Routine contains an unavailable exercise" });
      return;
    }
  }

  const [routine] = await db.insert(routinesTable).values({
    userId,
    programId: parsed.data.programId ?? null,
    name: parsed.data.name,
    dayOfWeek: parsed.data.dayOfWeek ?? null,
    exercises: (parsed.data.exercises as unknown[]) ?? [],
  }).returning();

  const [normalizedRoutine] = await normalizeRoutineExercises([routine], userId);
  res.status(201).json(GetRoutineResponse.parse({
    ...normalizedRoutine,
    programId: normalizedRoutine.programId ?? null,
    dayOfWeek: normalizedRoutine.dayOfWeek ?? null,
    createdAt: normalizedRoutine.createdAt.toISOString(),
  }));
});

router.get("/routines/:id", async (req, res): Promise<void> => {
  const params = GetRoutineParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const userId = req.appUser!.clerkUserId;
  const [routine] = await db.select().from(routinesTable).where(and(
    eq(routinesTable.id, params.data.id),
    eq(routinesTable.userId, userId),
  ));
  if (!routine) {
    res.status(404).json({ error: "Routine not found" });
    return;
  }

  const [normalizedRoutine] = await normalizeRoutineExercises([routine], userId);
  res.json(GetRoutineResponse.parse({
    ...normalizedRoutine,
    programId: normalizedRoutine.programId ?? null,
    dayOfWeek: normalizedRoutine.dayOfWeek ?? null,
    createdAt: normalizedRoutine.createdAt.toISOString(),
  }));
});

router.patch("/routines/:id", async (req, res): Promise<void> => {
  const params = UpdateRoutineParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const parsed = UpdateRoutineBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const updateData: Record<string, unknown> = {};
  if (parsed.data.name !== undefined) updateData.name = parsed.data.name;
  if (parsed.data.dayOfWeek !== undefined) updateData.dayOfWeek = parsed.data.dayOfWeek;
  if (parsed.data.exercises !== undefined) updateData.exercises = parsed.data.exercises;

  const userId = req.appUser!.clerkUserId;
  if (parsed.data.exercises !== undefined) {
    const exerciseIds = [...new Set(parsed.data.exercises.map((exercise) => exercise.exerciseId))];
    if (exerciseIds.length) {
      const available = await db.select({ id: exercisesTable.id }).from(exercisesTable).where(and(
        inArray(exercisesTable.id, exerciseIds),
        or(isNull(exercisesTable.userId), eq(exercisesTable.userId, userId)),
      ));
      if (available.length !== exerciseIds.length) {
        res.status(400).json({ error: "Routine contains an unavailable exercise" });
        return;
      }
    }
  }

  const [routine] = await db.update(routinesTable).set(updateData).where(and(
    eq(routinesTable.id, params.data.id),
    eq(routinesTable.userId, userId),
  )).returning();
  if (!routine) {
    res.status(404).json({ error: "Routine not found" });
    return;
  }

  const [normalizedRoutine] = await normalizeRoutineExercises([routine], userId);
  res.json(UpdateRoutineResponse.parse({
    ...normalizedRoutine,
    programId: normalizedRoutine.programId ?? null,
    dayOfWeek: normalizedRoutine.dayOfWeek ?? null,
    createdAt: normalizedRoutine.createdAt.toISOString(),
  }));
});

router.delete("/routines/:id", async (req, res): Promise<void> => {
  const params = DeleteRoutineParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [routine] = await db.delete(routinesTable).where(and(
    eq(routinesTable.id, params.data.id),
    eq(routinesTable.userId, req.appUser!.clerkUserId),
  )).returning();
  if (!routine) {
    res.status(404).json({ error: "Routine not found" });
    return;
  }

  res.sendStatus(204);
});

export default router;
