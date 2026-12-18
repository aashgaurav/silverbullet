import { Router, type IRouter } from "express";
import { eq, ilike, and, or, isNull } from "drizzle-orm";
import { db, exercisesTable } from "@workspace/db";
import {
  CreateExerciseBody,
  UpdateExerciseBody,
  GetExerciseParams,
  UpdateExerciseParams,
  DeleteExerciseParams,
  ListExercisesQueryParams,
  ListExercisesResponse,
  GetExerciseResponse,
  UpdateExerciseResponse,
} from "@workspace/api-zod";

const router: IRouter = Router();

function serializeExercise(e: typeof exercisesTable.$inferSelect) {
  return {
    id: e.id,
    name: e.name,
    muscleGroup: e.muscleGroup,
    category: e.category,
    modality: e.category.toLowerCase() === "cardio" && e.modality === "strength" ? "cardio" : e.modality,
    secondaryMuscles: e.secondaryMuscles ?? [],
    equipment: e.equipment ?? null,
    notes: e.notes ?? null,
    videoUrl: e.videoUrl ?? null,
    isCustom: e.isCustom,
  };
}

router.get("/exercises", async (req, res): Promise<void> => {
  const query = ListExercisesQueryParams.safeParse(req.query);
  if (!query.success) {
    res.status(400).json({ error: query.error.message });
    return;
  }

  const equipmentParam = req.query.equipment as string | undefined;
  const userId = req.appUser!.clerkUserId;

  let q = db.select().from(exercisesTable).$dynamic();
  const conditions = [or(isNull(exercisesTable.userId), eq(exercisesTable.userId, userId))!];
  if (query.data.muscleGroup) {
    conditions.push(ilike(exercisesTable.muscleGroup, query.data.muscleGroup));
  }
  if (equipmentParam) {
    conditions.push(ilike(exercisesTable.equipment, equipmentParam));
  }
  if (query.data.search) {
    conditions.push(ilike(exercisesTable.name, `%${query.data.search}%`));
  }
  if (query.data.modality) {
    conditions.push(query.data.modality === "cardio"
      ? or(eq(exercisesTable.modality, "cardio"), eq(exercisesTable.category, "cardio"))!
      : eq(exercisesTable.modality, query.data.modality));
  }
  if (conditions.length > 0) {
    q = q.where(and(...conditions));
  }

  const exercises = await q.orderBy(exercisesTable.name);
  res.json(ListExercisesResponse.parse(exercises.map(serializeExercise)));
});

router.post("/exercises", async (req, res): Promise<void> => {
  const parsed = CreateExerciseBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [exercise] = await db.insert(exercisesTable).values({
    userId: req.appUser!.clerkUserId,
    name: parsed.data.name,
    muscleGroup: parsed.data.muscleGroup,
    category: parsed.data.category,
    modality: parsed.data.modality ?? (parsed.data.category.toLowerCase() === "cardio" ? "cardio" : "strength"),
    secondaryMuscles: parsed.data.secondaryMuscles ?? [],
    equipment: parsed.data.equipment ?? null,
    notes: parsed.data.notes ?? null,
    videoUrl: (parsed.data as any).videoUrl ?? null,
    isCustom: true,
  }).returning();

  res.status(201).json(GetExerciseResponse.parse(serializeExercise(exercise)));
});

router.get("/exercises/:id", async (req, res): Promise<void> => {
  const params = GetExerciseParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [exercise] = await db.select().from(exercisesTable).where(and(
    eq(exercisesTable.id, params.data.id),
    or(isNull(exercisesTable.userId), eq(exercisesTable.userId, req.appUser!.clerkUserId)),
  ));
  if (!exercise) {
    res.status(404).json({ error: "Exercise not found" });
    return;
  }

  res.json(GetExerciseResponse.parse(serializeExercise(exercise)));
});

router.patch("/exercises/:id", async (req, res): Promise<void> => {
  const params = UpdateExerciseParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const parsed = UpdateExerciseBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const updateData: Record<string, unknown> = {};
  if (parsed.data.name !== undefined) updateData.name = parsed.data.name;
  if (parsed.data.muscleGroup !== undefined) updateData.muscleGroup = parsed.data.muscleGroup;
  if (parsed.data.category !== undefined) updateData.category = parsed.data.category;
  if (parsed.data.modality !== undefined) updateData.modality = parsed.data.modality;
  else if (parsed.data.category?.toLowerCase() === "cardio") updateData.modality = "cardio";
  if (parsed.data.secondaryMuscles !== undefined) updateData.secondaryMuscles = parsed.data.secondaryMuscles;
  if (parsed.data.equipment !== undefined) updateData.equipment = parsed.data.equipment;
  if (parsed.data.notes !== undefined) updateData.notes = parsed.data.notes;
  if ((parsed.data as any).videoUrl !== undefined) updateData.videoUrl = (parsed.data as any).videoUrl;

  const [exercise] = await db.update(exercisesTable).set(updateData).where(and(
    eq(exercisesTable.id, params.data.id),
    eq(exercisesTable.userId, req.appUser!.clerkUserId),
    eq(exercisesTable.isCustom, true),
  )).returning();
  if (!exercise) {
    res.status(404).json({ error: "Exercise not found" });
    return;
  }

  res.json(UpdateExerciseResponse.parse(serializeExercise(exercise)));
});

router.delete("/exercises/:id", async (req, res): Promise<void> => {
  const params = DeleteExerciseParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [exercise] = await db.delete(exercisesTable).where(and(
    eq(exercisesTable.id, params.data.id),
    eq(exercisesTable.userId, req.appUser!.clerkUserId),
    eq(exercisesTable.isCustom, true),
  )).returning();
  if (!exercise) {
    res.status(404).json({ error: "Exercise not found" });
    return;
  }

  res.sendStatus(204);
});

export default router;
