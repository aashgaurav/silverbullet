import { Router, type IRouter } from "express";
import { eq, ilike, and } from "drizzle-orm";
import { db, foodsTable, nutritionLogsTable, profileTable } from "@workspace/db";
import {
  CreateFoodBody,
  CreateNutritionLogBody,
  UpdateNutritionLogBody,
  UpdateNutritionLogParams,
  DeleteNutritionLogParams,
  ListNutritionLogsQueryParams,
  ListFoodsQueryParams,
  GetDailyNutritionSummaryQueryParams,
  ListNutritionLogsResponse,
  ListFoodsResponse,
  GetDailyNutritionSummaryResponse,
} from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/nutrition/foods", async (req, res): Promise<void> => {
  const query = ListFoodsQueryParams.safeParse(req.query);
  if (!query.success) {
    res.status(400).json({ error: query.error.message });
    return;
  }

  let q = db.select().from(foodsTable).$dynamic();
  if (query.data.search) {
    q = q.where(ilike(foodsTable.name, `%${query.data.search}%`));
  }

  const foods = await q.orderBy(foodsTable.name).limit(50);

  res.json(ListFoodsResponse.parse(foods.map(f => ({
    id: f.id,
    name: f.name,
    brand: f.brand ?? null,
    servingSize: f.servingSize,
    servingUnit: f.servingUnit,
    calories: f.calories,
    protein: f.protein,
    carbs: f.carbs,
    fat: f.fat,
    fiber: f.fiber ?? null,
    isCustom: f.isCustom,
  }))));
});

router.post("/nutrition/foods", async (req, res): Promise<void> => {
  const parsed = CreateFoodBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [food] = await db.insert(foodsTable).values({
    name: parsed.data.name,
    brand: parsed.data.brand ?? null,
    servingSize: parsed.data.servingSize,
    servingUnit: parsed.data.servingUnit,
    calories: parsed.data.calories,
    protein: parsed.data.protein,
    carbs: parsed.data.carbs,
    fat: parsed.data.fat,
    fiber: parsed.data.fiber ?? null,
    isCustom: true,
  }).returning();

  res.status(201).json({ ...food, brand: food.brand ?? null, fiber: food.fiber ?? null });
});

router.get("/nutrition/logs", async (req, res): Promise<void> => {
  const query = ListNutritionLogsQueryParams.safeParse(req.query);
  if (!query.success) {
    res.status(400).json({ error: query.error.message });
    return;
  }

  let q = db.select({ log: nutritionLogsTable, food: foodsTable }).from(nutritionLogsTable)
    .innerJoin(foodsTable, eq(nutritionLogsTable.foodId, foodsTable.id))
    .$dynamic();

  if (query.data.date) {
    q = q.where(eq(nutritionLogsTable.date, query.data.date.toISOString().slice(0, 10)));
  }

  const limit = query.data.limit ?? 100;
  const logs = await q.orderBy(nutritionLogsTable.createdAt).limit(limit);

  res.json(ListNutritionLogsResponse.parse(logs.map(({ log, food }) => ({
    id: log.id,
    foodId: log.foodId,
    foodName: food.name,
    date: log.date,
    meal: log.meal,
    servings: log.servings,
    calories: food.calories * log.servings,
    protein: food.protein * log.servings,
    carbs: food.carbs * log.servings,
    fat: food.fat * log.servings,
    createdAt: log.createdAt.toISOString(),
  }))));
});

router.post("/nutrition/logs", async (req, res): Promise<void> => {
  const parsed = CreateNutritionLogBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [food] = await db.select().from(foodsTable).where(eq(foodsTable.id, parsed.data.foodId));
  if (!food) {
    res.status(404).json({ error: "Food not found" });
    return;
  }

  const [log] = await db.insert(nutritionLogsTable).values({
    foodId: parsed.data.foodId,
    date: (parsed.data.date ?? new Date().toISOString()).split("T")[0],
    meal: parsed.data.meal,
    servings: parsed.data.servings,
  }).returning();

  res.status(201).json({
    id: log.id,
    foodId: log.foodId,
    foodName: food.name,
    date: log.date,
    meal: log.meal,
    servings: log.servings,
    calories: food.calories * log.servings,
    protein: food.protein * log.servings,
    carbs: food.carbs * log.servings,
    fat: food.fat * log.servings,
    createdAt: log.createdAt.toISOString(),
  });
});

router.patch("/nutrition/logs/:id", async (req, res): Promise<void> => {
  const params = UpdateNutritionLogParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const parsed = UpdateNutritionLogBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const updateData: Record<string, unknown> = {};
  if (parsed.data.meal !== undefined) updateData.meal = parsed.data.meal;
  if (parsed.data.servings !== undefined) updateData.servings = parsed.data.servings;

  const [log] = await db.update(nutritionLogsTable).set(updateData).where(eq(nutritionLogsTable.id, params.data.id)).returning();
  if (!log) {
    res.status(404).json({ error: "Log not found" });
    return;
  }

  const [food] = await db.select().from(foodsTable).where(eq(foodsTable.id, log.foodId));

  res.json({
    id: log.id,
    foodId: log.foodId,
    foodName: food?.name ?? "",
    date: log.date,
    meal: log.meal,
    servings: log.servings,
    calories: (food?.calories ?? 0) * log.servings,
    protein: (food?.protein ?? 0) * log.servings,
    carbs: (food?.carbs ?? 0) * log.servings,
    fat: (food?.fat ?? 0) * log.servings,
    createdAt: log.createdAt.toISOString(),
  });
});

router.delete("/nutrition/logs/:id", async (req, res): Promise<void> => {
  const params = DeleteNutritionLogParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [log] = await db.delete(nutritionLogsTable).where(eq(nutritionLogsTable.id, params.data.id)).returning();
  if (!log) {
    res.status(404).json({ error: "Log not found" });
    return;
  }

  res.sendStatus(204);
});

router.get("/nutrition/daily-summary", async (req, res): Promise<void> => {
  const dateParam = req.query.date as string | undefined;
  const date = dateParam ? dateParam.split("T")[0] : new Date().toISOString().split("T")[0];

  const [profile] = await db.select().from(profileTable).limit(1);
  const calorieGoal = profile?.dailyCalorieGoal ?? 2000;
  const proteinGoal = profile?.proteinGoal ?? 150;
  const carbsGoal = profile?.carbsGoal ?? 200;
  const fatGoal = profile?.fatGoal ?? 65;

  const logs = await db.select({ log: nutritionLogsTable, food: foodsTable })
    .from(nutritionLogsTable)
    .innerJoin(foodsTable, eq(nutritionLogsTable.foodId, foodsTable.id))
    .where(eq(nutritionLogsTable.date, date))
    .orderBy(nutritionLogsTable.createdAt);

  const logItems = logs.map(({ log, food }) => ({
    id: log.id,
    foodId: log.foodId,
    foodName: food.name,
    date: log.date,
    meal: log.meal,
    servings: log.servings,
    calories: food.calories * log.servings,
    protein: food.protein * log.servings,
    carbs: food.carbs * log.servings,
    fat: food.fat * log.servings,
    createdAt: log.createdAt.toISOString(),
  }));

  const totals = logItems.reduce((acc, l) => ({
    calories: acc.calories + l.calories,
    protein: acc.protein + l.protein,
    carbs: acc.carbs + l.carbs,
    fat: acc.fat + l.fat,
  }), { calories: 0, protein: 0, carbs: 0, fat: 0 });

  res.json(GetDailyNutritionSummaryResponse.parse({
    date,
    calories: totals.calories,
    calorieGoal,
    protein: totals.protein,
    proteinGoal,
    carbs: totals.carbs,
    carbsGoal,
    fat: totals.fat,
    fatGoal,
    logs: logItems,
  }));
});

export default router;
