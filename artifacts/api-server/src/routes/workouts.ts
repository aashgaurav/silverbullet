import { Router, type IRouter } from "express";
import { eq, desc, sql, inArray } from "drizzle-orm";
import { db, exercisesTable, workoutsTable, routinesTable } from "@workspace/db";
import {
  CreateWorkoutBody,
  UpdateWorkoutBody,
  GetWorkoutParams,
  UpdateWorkoutParams,
  DeleteWorkoutParams,
  ListWorkoutsQueryParams,
  ListWorkoutsResponse,
  GetWorkoutResponse,
  UpdateWorkoutResponse,
  GetWeeklyWorkoutStatsResponse,
} from "@workspace/api-zod";
import type { ExerciseModality, WorkoutSet } from "./types";

const router: IRouter = Router();

function calcVolume(sets: WorkoutSet[]): number {
  return sets.reduce((acc, s) => acc + ((s.reps ?? 0) * (s.weight ?? 0)), 0);
}

async function enrichWorkoutSetGroups(groups: WorkoutSet[][]): Promise<WorkoutSet[][]> {
  const exerciseIds = [...new Set(groups.flat()
    .map((set) => set.exerciseId)
    .filter((id) => Number.isInteger(id) && id > 0))];
  const exerciseRows = exerciseIds.length
    ? await db.select({
        id: exercisesTable.id,
        name: exercisesTable.name,
        category: exercisesTable.category,
        modality: exercisesTable.modality,
      }).from(exercisesTable).where(inArray(exercisesTable.id, exerciseIds))
    : [];
  const exercises = new Map(exerciseRows.map((exercise) => [
    exercise.id,
    {
      name: exercise.name,
      modality: exercise.category.toLowerCase() === "cardio" && exercise.modality === "strength"
        ? "cardio" as ExerciseModality
        : exercise.modality as ExerciseModality,
    },
  ]));

  return groups.map((group) => group.map((set) => {
    const exercise = exercises.get(set.exerciseId);
    return {
      ...set,
      exerciseName: set.exerciseName || exercise?.name || null,
      modality: set.modality ?? exercise?.modality ?? "strength",
    };
  }));
}

router.get("/workouts/stats/weekly", async (_req, res): Promise<void> => {
  const workouts = await db.select({ date: workoutsTable.date, totalVolume: workoutsTable.totalVolume }).from(workoutsTable).orderBy(workoutsTable.date);

  const weekMap = new Map<string, { count: number; totalVolume: number }>();
  for (const w of workouts) {
    const d = new Date(w.date);
    const dayOfWeek = d.getDay();
    const monday = new Date(d);
    monday.setDate(d.getDate() - ((dayOfWeek + 6) % 7));
    const weekKey = monday.toISOString().split("T")[0];
    const existing = weekMap.get(weekKey) ?? { count: 0, totalVolume: 0 };
    weekMap.set(weekKey, { count: existing.count + 1, totalVolume: existing.totalVolume + (w.totalVolume ?? 0) });
  }

  const stats = Array.from(weekMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-12)
    .map(([week, data]) => ({ week, count: data.count, totalVolume: data.totalVolume }));

  res.json(GetWeeklyWorkoutStatsResponse.parse(stats));
});

router.get("/workouts", async (req, res): Promise<void> => {
  const query = ListWorkoutsQueryParams.safeParse(req.query);
  if (!query.success) {
    res.status(400).json({ error: query.error.message });
    return;
  }

  const limit = query.data.limit ?? 50;
  const offset = query.data.offset ?? 0;

  const workouts = await db.select().from(workoutsTable).orderBy(desc(workoutsTable.date)).limit(limit).offset(offset);
  const normalizedSets = await enrichWorkoutSetGroups(
    workouts.map((workout) => (workout.sets as WorkoutSet[]) || []),
  );

  const routineIds = workouts.map(w => w.routineId).filter(Boolean) as number[];
  const routineMap = new Map<number, string>();
  if (routineIds.length > 0) {
    const routines = await db.select({ id: routinesTable.id, name: routinesTable.name }).from(routinesTable).where(sql`${routinesTable.id} = ANY(${routineIds})`);
    routines.forEach(r => routineMap.set(r.id, r.name));
  }

  res.json(ListWorkoutsResponse.parse(workouts.map((w, index) => ({
    id: w.id,
    routineId: w.routineId ?? null,
    routineName: w.routineId ? (routineMap.get(w.routineId) ?? null) : null,
    date: w.date,
    durationMinutes: w.durationMinutes ?? null,
    notes: w.notes ?? null,
    sets: normalizedSets[index],
    totalVolume: w.totalVolume ?? 0,
    createdAt: w.createdAt.toISOString(),
  }))));
});

router.post("/workouts", async (req, res): Promise<void> => {
  const parsed = CreateWorkoutBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const rawSets = (parsed.data.sets as WorkoutSet[]) || [];
  const [sets] = await enrichWorkoutSetGroups([rawSets]);
  const totalVolume = calcVolume(sets);

  const [workout] = await db.insert(workoutsTable).values({
    routineId: parsed.data.routineId ?? null,
    date: (parsed.data.date ?? new Date().toISOString()).split("T")[0],
    durationMinutes: parsed.data.durationMinutes ?? null,
    notes: parsed.data.notes ?? null,
    sets: sets as unknown[],
    totalVolume,
  }).returning();

  const routineName = workout.routineId ? (await db.select({ name: routinesTable.name }).from(routinesTable).where(eq(routinesTable.id, workout.routineId)))[0]?.name ?? null : null;

  res.status(201).json(GetWorkoutResponse.parse({
    ...workout,
    routineId: workout.routineId ?? null,
    routineName,
    durationMinutes: workout.durationMinutes ?? null,
    notes: workout.notes ?? null,
    sets: (workout.sets as WorkoutSet[]) || [],
    totalVolume: workout.totalVolume ?? 0,
    createdAt: workout.createdAt.toISOString(),
  }));
});

router.get("/workouts/:id", async (req, res): Promise<void> => {
  const params = GetWorkoutParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [workout] = await db.select().from(workoutsTable).where(eq(workoutsTable.id, params.data.id));
  if (!workout) {
    res.status(404).json({ error: "Workout not found" });
    return;
  }

  const routineName = workout.routineId ? (await db.select({ name: routinesTable.name }).from(routinesTable).where(eq(routinesTable.id, workout.routineId)))[0]?.name ?? null : null;
  const [sets] = await enrichWorkoutSetGroups([(workout.sets as WorkoutSet[]) || []]);

  res.json(GetWorkoutResponse.parse({
    ...workout,
    routineId: workout.routineId ?? null,
    routineName,
    durationMinutes: workout.durationMinutes ?? null,
    notes: workout.notes ?? null,
    sets,
    totalVolume: workout.totalVolume ?? 0,
    createdAt: workout.createdAt.toISOString(),
  }));
});

router.patch("/workouts/:id", async (req, res): Promise<void> => {
  const params = UpdateWorkoutParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const parsed = UpdateWorkoutBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const updateData: Record<string, unknown> = {};
  if (parsed.data.date !== undefined) updateData.date = parsed.data.date;
  if (parsed.data.durationMinutes !== undefined) updateData.durationMinutes = parsed.data.durationMinutes;
  if (parsed.data.notes !== undefined) updateData.notes = parsed.data.notes;
  if (parsed.data.sets !== undefined) {
    const [sets] = await enrichWorkoutSetGroups([parsed.data.sets as WorkoutSet[]]);
    updateData.sets = sets;
    updateData.totalVolume = calcVolume(sets);
  }

  const [workout] = await db.update(workoutsTable).set(updateData).where(eq(workoutsTable.id, params.data.id)).returning();
  if (!workout) {
    res.status(404).json({ error: "Workout not found" });
    return;
  }

  const routineName = workout.routineId ? (await db.select({ name: routinesTable.name }).from(routinesTable).where(eq(routinesTable.id, workout.routineId)))[0]?.name ?? null : null;
  const [sets] = await enrichWorkoutSetGroups([(workout.sets as WorkoutSet[]) || []]);

  res.json(UpdateWorkoutResponse.parse({
    ...workout,
    routineId: workout.routineId ?? null,
    routineName,
    durationMinutes: workout.durationMinutes ?? null,
    notes: workout.notes ?? null,
    sets,
    totalVolume: workout.totalVolume ?? 0,
    createdAt: workout.createdAt.toISOString(),
  }));
});

router.delete("/workouts/:id", async (req, res): Promise<void> => {
  const params = DeleteWorkoutParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [workout] = await db.delete(workoutsTable).where(eq(workoutsTable.id, params.data.id)).returning();
  if (!workout) {
    res.status(404).json({ error: "Workout not found" });
    return;
  }

  res.sendStatus(204);
});

export default router;
