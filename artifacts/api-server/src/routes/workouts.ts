import { Router, type IRouter } from "express";
import { and, eq, desc, gt, inArray, isNull, lte, or, sql } from "drizzle-orm";
import { db, exercisePersonalRecordsTable, exercisesTable, workoutsTable, routinesTable } from "@workspace/db";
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
  GetExerciseProgressResponse,
} from "@workspace/api-zod";
import { normalizeExerciseModality, type ExerciseModality, type WorkoutSet, type WorkoutSetup, type WorkoutSetupSegment } from "./types";
import { getOwnedWorkoutGym } from "../lib/workout-gym";
import { validateWorkoutSetup } from "../lib/workout-setup";
import {
  correctWorkoutSets,
  isWorkoutSetEditable,
  WORKOUT_SET_EDIT_WINDOW_MS,
} from "../lib/workout-set-corrections";
import { calculateWorkoutCompletion } from "../lib/workout-completion";
import { resolveWorkoutSetModality } from "../lib/workout-set-modality";
import { getExerciseProgressForUser } from "../lib/exercise-progress";

const router: IRouter = Router();

function calcVolume(sets: WorkoutSet[]): number {
  return sets.reduce((acc, s) => acc + ((s.reps ?? 0) * (s.weight ?? 0)), 0);
}

async function enrichWorkoutSetGroups(groups: WorkoutSet[][], userId: string): Promise<WorkoutSet[][]> {
  const exerciseIds = [...new Set(groups.flat()
    .map((set) => set.exerciseId)
    .filter((id) => Number.isInteger(id) && id > 0))];
  const exerciseRows = exerciseIds.length
    ? await db.select({
        id: exercisesTable.id,
        name: exercisesTable.name,
        category: exercisesTable.category,
        modality: exercisesTable.modality,
      }).from(exercisesTable).where(and(
        inArray(exercisesTable.id, exerciseIds),
        or(isNull(exercisesTable.userId), eq(exercisesTable.userId, userId)),
      ))
    : [];
  const exercises = new Map(exerciseRows.map((exercise) => [
    exercise.id,
    {
      name: exercise.name,
      category: exercise.category,
      modality: exercise.category.toLowerCase() === "cardio" && exercise.modality === "strength"
        ? "cardio" as ExerciseModality
        : normalizeExerciseModality(exercise.modality),
    },
  ]));

  return groups.map((group) => group.map((set) => {
    const exercise = exercises.get(set.exerciseId);
    return {
      ...set,
      exerciseName: set.exerciseName || exercise?.name || null,
      modality: resolveWorkoutSetModality(set, exercise),
    };
  }));
}

async function ownsExerciseIds(ids: number[], userId: string): Promise<boolean> {
  const exerciseIds = [...new Set(ids)];
  if (!exerciseIds.length) return true;
  const available = await db.select({ id: exercisesTable.id }).from(exercisesTable).where(and(
    inArray(exercisesTable.id, exerciseIds),
    or(isNull(exercisesTable.userId), eq(exercisesTable.userId, userId)),
  ));
  return available.length === exerciseIds.length;
}

router.get("/workouts/stats/weekly", async (req, res): Promise<void> => {
  const workouts = await db.select({ date: workoutsTable.date, totalVolume: workoutsTable.totalVolume }).from(workoutsTable)
    .where(eq(workoutsTable.userId, req.appUser!.clerkUserId)).orderBy(workoutsTable.date);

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

router.get("/workouts/exercise-progress", async (req, res): Promise<void> => {
  const progress = await getExerciseProgressForUser(req.appUser!.clerkUserId);
  res.json(GetExerciseProgressResponse.parse(progress));
});

router.get("/workouts", async (req, res): Promise<void> => {
  const query = ListWorkoutsQueryParams.safeParse(req.query);
  if (!query.success) {
    res.status(400).json({ error: query.error.message });
    return;
  }

  const limit = query.data.limit ?? 50;
  const offset = query.data.offset ?? 0;
  const userId = req.appUser!.clerkUserId;

  const workouts = await db.select().from(workoutsTable).where(eq(workoutsTable.userId, userId))
    .orderBy(desc(workoutsTable.date)).limit(limit).offset(offset);
  const normalizedSets = await enrichWorkoutSetGroups(
    workouts.map((workout) => (workout.sets as WorkoutSet[]) || []),
    userId,
  );

  const routineIds = workouts.map(w => w.routineId).filter(Boolean) as number[];
  const routineMap = new Map<number, string>();
  if (routineIds.length > 0) {
    const routines = await db.select({ id: routinesTable.id, name: routinesTable.name }).from(routinesTable).where(and(
      inArray(routinesTable.id, routineIds),
      eq(routinesTable.userId, userId),
    ));
    routines.forEach(r => routineMap.set(r.id, r.name));
  }

  res.json(ListWorkoutsResponse.parse(workouts.map((w, index) => ({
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
  const userId = req.appUser!.clerkUserId;
  const setup = parsed.data.setup as WorkoutSetup | undefined;
  const setupError = validateWorkoutSetup(setup);
  if (setupError) {
    res.status(400).json({ error: setupError });
    return;
  }
  const setupSegments = (parsed.data.setupSegments as WorkoutSetupSegment[] | undefined) ?? [];
  const segmentIds = new Set(setupSegments.map((segment) => segment.id));
  if (segmentIds.size !== setupSegments.length || rawSets.some((set) => set.setupSegmentId != null && !segmentIds.has(set.setupSegmentId))
    || (setupSegments.length > 0 && rawSets.some((set) => !set.setupSegmentId))) {
    res.status(400).json({ error: "Workout sets must reference unique setup segments" });
    return;
  }
  for (const segment of setupSegments) {
    const segmentError = validateWorkoutSetup(segment.setup);
    if (segmentError) {
      res.status(400).json({ error: segmentError });
      return;
    }
  }
  if (!await ownsExerciseIds([
    ...rawSets.map((set) => set.exerciseId),
    ...(setup?.exercises ?? []).map((exercise) => exercise.exerciseId),
    ...setupSegments.flatMap((segment) => segment.setup.exercises?.map((exercise) => exercise.exerciseId) ?? []),
  ], userId)) {
    res.status(400).json({ error: "Workout contains an unavailable exercise" });
    return;
  }
  if (parsed.data.routineId != null) {
    const [routine] = await db.select({ id: routinesTable.id }).from(routinesTable).where(and(
      eq(routinesTable.id, parsed.data.routineId),
      eq(routinesTable.userId, userId),
    ));
    if (!routine) {
      res.status(404).json({ error: "Routine not found" });
      return;
    }
  }
  const gymProfile = parsed.data.gymProfileId == null
    ? null
    : await getOwnedWorkoutGym(userId, parsed.data.gymProfileId);
  if (parsed.data.gymProfileId != null && !gymProfile) {
    res.status(404).json({ error: "Gym profile not found" });
    return;
  }
  const workoutDate = (parsed.data.date ?? new Date().toISOString()).split("T")[0];
  const { workout, completion } = await db.transaction(async (tx) => {
    // Serialize writes per account so two simultaneous completions cannot
    // race each other when comparing milestones and first-time records.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${userId})::bigint)`);
    const historyRows = await tx.select({
      date: workoutsTable.date,
      sets: workoutsTable.sets,
    }).from(workoutsTable).where(eq(workoutsTable.userId, userId));
    const historySets = await enrichWorkoutSetGroups(
      historyRows.map((row) => (row.sets as WorkoutSet[]) || []),
      userId,
    );
    const priorWorkouts = historyRows.map((row, index) => ({ date: row.date, sets: historySets[index] }));
    const [sets] = await enrichWorkoutSetGroups([rawSets], userId);
    const currentExerciseIds = [...new Set(sets
      .filter((set) => set.completed && set.weight != null && set.weight > 0 && (set.reps ?? 0) > 0)
      .map((set) => set.exerciseId))];
    const savedBests = currentExerciseIds.length
      ? await tx.select({
          exerciseId: exercisePersonalRecordsTable.exerciseId,
          maxSetWeight: exercisePersonalRecordsTable.maxSetWeight,
          maxWorkoutVolume: exercisePersonalRecordsTable.maxWorkoutVolume,
        }).from(exercisePersonalRecordsTable).where(and(
          eq(exercisePersonalRecordsTable.userId, userId),
          inArray(exercisePersonalRecordsTable.exerciseId, currentExerciseIds),
        ))
      : [];
    const completion = calculateWorkoutCompletion(workoutDate, priorWorkouts, sets, savedBests);
    const totalVolume = calcVolume(completion.sets);
    const [workout] = await tx.insert(workoutsTable).values({
      userId,
      routineId: parsed.data.routineId ?? null,
      gymProfileId: gymProfile?.id ?? null,
      gymProfileName: gymProfile?.name ?? null,
      date: workoutDate,
      durationMinutes: parsed.data.durationMinutes ?? null,
      notes: parsed.data.notes ?? null,
      setup: setup ?? null,
      setupSegments: setupSegments.length ? setupSegments : null,
      sets: completion.sets as unknown[],
      totalVolume,
    }).returning();
    if (completion.bests.length) {
      await tx.insert(exercisePersonalRecordsTable).values(completion.bests.map((best) => ({
        userId,
        exerciseId: best.exerciseId,
        maxSetWeight: best.maxSetWeight,
        maxWorkoutVolume: best.maxWorkoutVolume,
      }))).onConflictDoUpdate({
        target: [exercisePersonalRecordsTable.userId, exercisePersonalRecordsTable.exerciseId],
        set: {
          maxSetWeight: sql`greatest(${exercisePersonalRecordsTable.maxSetWeight}, excluded.max_set_weight)`,
          maxWorkoutVolume: sql`greatest(${exercisePersonalRecordsTable.maxWorkoutVolume}, excluded.max_workout_volume)`,
          updatedAt: new Date(),
        },
      });
    }
    return { workout, completion };
  });

  const routineName = workout.routineId ? (await db.select({ name: routinesTable.name }).from(routinesTable).where(and(
    eq(routinesTable.id, workout.routineId),
    eq(routinesTable.userId, userId),
  )))[0]?.name ?? null : null;

  res.status(201).json(GetWorkoutResponse.parse({
    ...workout,
    routineId: workout.routineId ?? null,
    routineName,
    gymProfileId: workout.gymProfileId ?? null,
    gymProfileName: workout.gymProfileName ?? null,
    durationMinutes: workout.durationMinutes ?? null,
    notes: workout.notes ?? null,
    setup: (workout.setup as WorkoutSetup | null) ?? null,
    setupSegments: (workout.setupSegments as WorkoutSetupSegment[] | null) ?? undefined,
    sets: (workout.sets as WorkoutSet[]) || [],
    totalVolume: workout.totalVolume ?? 0,
    celebration: completion.celebration,
    personalRecords: completion.personalRecords,
    createdAt: workout.createdAt.toISOString(),
  }));
});

router.get("/workouts/:id", async (req, res): Promise<void> => {
  const params = GetWorkoutParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const userId = req.appUser!.clerkUserId;
  const [workout] = await db.select().from(workoutsTable).where(and(
    eq(workoutsTable.id, params.data.id),
    eq(workoutsTable.userId, userId),
  ));
  if (!workout) {
    res.status(404).json({ error: "Workout not found" });
    return;
  }

  const routineName = workout.routineId ? (await db.select({ name: routinesTable.name }).from(routinesTable).where(and(
    eq(routinesTable.id, workout.routineId),
    eq(routinesTable.userId, userId),
  )))[0]?.name ?? null : null;
  const [sets] = await enrichWorkoutSetGroups([(workout.sets as WorkoutSet[]) || []], userId);

  res.json(GetWorkoutResponse.parse({
    ...workout,
    routineId: workout.routineId ?? null,
    routineName,
    gymProfileId: workout.gymProfileId ?? null,
    gymProfileName: workout.gymProfileName ?? null,
    durationMinutes: workout.durationMinutes ?? null,
    notes: workout.notes ?? null,
    setup: (workout.setup as WorkoutSetup | null) ?? null,
    setupSegments: (workout.setupSegments as WorkoutSetupSegment[] | null) ?? undefined,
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
  if (parsed.data.gymProfileId !== undefined) {
    if (parsed.data.gymProfileId === null) {
      updateData.gymProfileId = null;
      updateData.gymProfileName = null;
    } else {
      const gymProfile = await getOwnedWorkoutGym(req.appUser!.clerkUserId, parsed.data.gymProfileId);
      if (!gymProfile) {
        res.status(404).json({ error: "Gym profile not found" });
        return;
      }
      updateData.gymProfileId = gymProfile.id;
      updateData.gymProfileName = gymProfile.name;
    }
  }
  if (parsed.data.date !== undefined) updateData.date = parsed.data.date;
  if (parsed.data.durationMinutes !== undefined) updateData.durationMinutes = parsed.data.durationMinutes;
  if (parsed.data.notes !== undefined) updateData.notes = parsed.data.notes;
  if (parsed.data.setup !== undefined) {
    const setup = parsed.data.setup as WorkoutSetup | null;
    const setupError = validateWorkoutSetup(setup);
    if (setupError) {
      res.status(400).json({ error: setupError });
      return;
    }
    if (setup && !await ownsExerciseIds(setup.exercises?.map((exercise) => exercise.exerciseId) ?? [], req.appUser!.clerkUserId)) {
      res.status(400).json({ error: "Workout setup contains an unavailable exercise" });
      return;
    }
    updateData.setup = setup;
  }
  if (parsed.data.sets !== undefined) {
    const userId = req.appUser!.clerkUserId;
    const [existingWorkout] = await db.select({
      createdAt: workoutsTable.createdAt,
      sets: workoutsTable.sets,
    }).from(workoutsTable).where(and(
      eq(workoutsTable.id, params.data.id),
      eq(workoutsTable.userId, userId),
    ));
    if (!existingWorkout) {
      res.status(404).json({ error: "Workout not found" });
      return;
    }
    if (!isWorkoutSetEditable(existingWorkout.createdAt)) {
      res.status(403).json({ error: "Workout sets can only be edited within 48 hours of completion" });
      return;
    }
    const corrected = correctWorkoutSets(
      (existingWorkout.sets as WorkoutSet[]) || [],
      parsed.data.sets,
    );
    if (!corrected.sets) {
      res.status(400).json({ error: corrected.error });
      return;
    }
    const [sets] = await enrichWorkoutSetGroups([corrected.sets], userId);
    updateData.sets = sets;
    updateData.totalVolume = calcVolume(sets);
  }

  const userId = req.appUser!.clerkUserId;
  const updateConditions = [
    eq(workoutsTable.id, params.data.id),
    eq(workoutsTable.userId, userId),
  ];
  if (parsed.data.sets !== undefined) {
    const now = new Date();
    updateConditions.push(gt(
      workoutsTable.createdAt,
      new Date(now.getTime() - WORKOUT_SET_EDIT_WINDOW_MS),
    ));
    updateConditions.push(lte(workoutsTable.createdAt, now));
  }
  const [workout] = await db.update(workoutsTable).set(updateData).where(and(
    ...updateConditions,
  )).returning();
  if (!workout) {
    if (parsed.data.sets !== undefined) {
      res.status(403).json({ error: "Workout sets can only be edited within 48 hours of completion" });
      return;
    }
    res.status(404).json({ error: "Workout not found" });
    return;
  }

  const routineName = workout.routineId ? (await db.select({ name: routinesTable.name }).from(routinesTable).where(and(
    eq(routinesTable.id, workout.routineId),
    eq(routinesTable.userId, userId),
  )))[0]?.name ?? null : null;
  const [sets] = await enrichWorkoutSetGroups([(workout.sets as WorkoutSet[]) || []], userId);

  res.json(UpdateWorkoutResponse.parse({
    ...workout,
    routineId: workout.routineId ?? null,
    routineName,
    gymProfileId: workout.gymProfileId ?? null,
    gymProfileName: workout.gymProfileName ?? null,
    durationMinutes: workout.durationMinutes ?? null,
    notes: workout.notes ?? null,
    setup: (workout.setup as WorkoutSetup | null) ?? null,
    setupSegments: (workout.setupSegments as WorkoutSetupSegment[] | null) ?? undefined,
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

  const [workout] = await db.delete(workoutsTable).where(and(
    eq(workoutsTable.id, params.data.id),
    eq(workoutsTable.userId, req.appUser!.clerkUserId),
  )).returning();
  if (!workout) {
    res.status(404).json({ error: "Workout not found" });
    return;
  }

  res.sendStatus(204);
});

export default router;
