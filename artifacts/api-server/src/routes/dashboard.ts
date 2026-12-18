import { Router, type IRouter } from "express";
import { and, desc, eq } from "drizzle-orm";
import { db, workoutsTable, nutritionLogsTable, bodyMetricsTable, profileTable, programsTable, foodsTable } from "@workspace/db";
import {
  GetDashboardSummaryResponse,
  GetRecentActivityResponse,
} from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/dashboard/summary", async (req, res): Promise<void> => {
  const userId = req.appUser!.clerkUserId;
  const [profile] = await db.select().from(profileTable).where(eq(profileTable.userId, userId)).limit(1);
  const calorieGoal = profile?.dailyCalorieGoal ?? 2000;

  const allWorkouts = await db.select({ id: workoutsTable.id, date: workoutsTable.date }).from(workoutsTable)
    .where(eq(workoutsTable.userId, userId)).orderBy(desc(workoutsTable.date));

  const today = new Date().toISOString().split("T")[0];
  const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().split("T")[0];

  const workoutsThisWeek = allWorkouts.filter(w => w.date >= weekAgo).length;

  // streak
  let streakDays = 0;
  const dateSet = new Set(allWorkouts.map(w => w.date));
  let checkDate = new Date();
  for (let i = 0; i < 365; i++) {
    const d = checkDate.toISOString().split("T")[0];
    if (dateSet.has(d)) {
      streakDays++;
      checkDate.setDate(checkDate.getDate() - 1);
    } else if (i === 0) {
      checkDate.setDate(checkDate.getDate() - 1);
    } else {
      break;
    }
  }

  // today's calories
  const todayLogs = await db.select({ log: nutritionLogsTable, food: foodsTable })
    .from(nutritionLogsTable)
    .innerJoin(foodsTable, eq(nutritionLogsTable.foodId, foodsTable.id))
    .where(and(eq(nutritionLogsTable.date, today), eq(nutritionLogsTable.userId, userId)));
  const caloriesToday = todayLogs.reduce((acc, { log, food }) => acc + food.calories * log.servings, 0);

  // weight
  const [latestMetric] = await db.select({ weight: bodyMetricsTable.weight, date: bodyMetricsTable.date }).from(bodyMetricsTable)
    .where(eq(bodyMetricsTable.userId, userId)).orderBy(desc(bodyMetricsTable.date)).limit(1);
  const [prevMetric] = await db.select({ weight: bodyMetricsTable.weight }).from(bodyMetricsTable)
    .where(eq(bodyMetricsTable.userId, userId)).orderBy(desc(bodyMetricsTable.date)).limit(1).offset(1);

  const currentWeight = latestMetric?.weight ?? null;
  const weightChange = currentWeight != null && prevMetric?.weight != null ? currentWeight - prevMetric.weight : null;

  // active program
  const [activeProgram] = await db.select({ name: programsTable.name }).from(programsTable).where(
    and(eq(programsTable.isActive, true), eq(programsTable.userId, userId)),
  ).limit(1);

  res.json(GetDashboardSummaryResponse.parse({
    totalWorkouts: allWorkouts.length,
    workoutsThisWeek,
    currentWeight,
    weightChange,
    caloriesConsumedToday: Math.round(caloriesToday),
    dailyCalorieGoal: calorieGoal,
    streakDays,
    activeProgram: activeProgram?.name ?? null,
  }));
});

router.get("/dashboard/recent-activity", async (req, res): Promise<void> => {
  const userId = req.appUser!.clerkUserId;
  const recentWorkouts = await db.select({ id: workoutsTable.id, date: workoutsTable.date, notes: workoutsTable.notes, totalVolume: workoutsTable.totalVolume })
    .from(workoutsTable).where(eq(workoutsTable.userId, userId)).orderBy(desc(workoutsTable.date)).limit(5);

  const recentMetrics = await db.select({ id: bodyMetricsTable.id, date: bodyMetricsTable.date, weight: bodyMetricsTable.weight })
    .from(bodyMetricsTable).where(eq(bodyMetricsTable.userId, userId)).orderBy(desc(bodyMetricsTable.date)).limit(3);

  let seq = 1;
  const activities = [
    ...recentWorkouts.map((w) => ({
      id: seq++,
      type: "workout" as const,
      description: `Workout logged — ${Math.round(w.totalVolume ?? 0)} kg total volume`,
      date: w.date,
      metadata: { workoutId: w.id },
    })),
    ...recentMetrics.filter(m => m.weight != null).map((m) => ({
      id: seq++,
      type: "body_metric" as const,
      description: `Weight logged — ${m.weight} kg`,
      date: m.date,
      metadata: { metricId: m.id },
    })),
  ].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 8);

  res.json(GetRecentActivityResponse.parse(activities));
});

export default router;
