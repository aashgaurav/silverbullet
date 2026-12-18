import { Router, type IRouter } from "express";
import { and, eq, asc } from "drizzle-orm";
import { db, bodyMetricsTable, programsTable } from "@workspace/db";
import {
  CreateBodyMetricBody,
  UpdateBodyMetricBody,
  UpdateBodyMetricParams,
  DeleteBodyMetricParams,
  ListBodyMetricsQueryParams,
  ListBodyMetricsResponse,
  GetBodyProgressResponse,
} from "@workspace/api-zod";

const router: IRouter = Router();

function mapMetric(m: typeof bodyMetricsTable.$inferSelect) {
  return {
    id: m.id,
    date: m.date,
    programId: m.programId ?? null,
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
    leftArm: m.leftArm ?? null,
    rightArm: m.rightArm ?? null,
    leftThigh: m.leftThigh ?? null,
    rightThigh: m.rightThigh ?? null,
    leftCalf: m.leftCalf ?? null,
    rightCalf: m.rightCalf ?? null,
    notes: m.notes ?? null,
    createdAt: m.createdAt.toISOString(),
  };
}

router.get("/body-metrics/progress", async (req, res): Promise<void> => {
  const metrics = await db.select().from(bodyMetricsTable)
    .where(eq(bodyMetricsTable.userId, req.appUser!.clerkUserId))
    .orderBy(asc(bodyMetricsTable.date));

  const weightHistory = metrics.filter(m => m.weight != null).map(m => ({ date: m.date, value: m.weight! }));
  const bodyFatHistory = metrics.filter(m => m.bodyFat != null).map(m => ({ date: m.date, value: m.bodyFat! }));
  const measurements = {
    chest: metrics.filter(m => m.chest != null).map(m => ({ date: m.date, value: m.chest! })),
    neck: metrics.filter(m => m.neck != null).map(m => ({ date: m.date, value: m.neck! })),
    waist: metrics.filter(m => m.waist != null).map(m => ({ date: m.date, value: m.waist! })),
    hips: metrics.filter(m => m.hips != null).map(m => ({ date: m.date, value: m.hips! })),
    shoulders: metrics.filter(m => m.shoulders != null).map(m => ({ date: m.date, value: m.shoulders! })),
    leftBiceps: metrics.filter(m => m.leftBiceps != null).map(m => ({ date: m.date, value: m.leftBiceps! })),
    rightBiceps: metrics.filter(m => m.rightBiceps != null).map(m => ({ date: m.date, value: m.rightBiceps! })),
    leftTriceps: metrics.filter(m => m.leftTriceps != null).map(m => ({ date: m.date, value: m.leftTriceps! })),
    rightTriceps: metrics.filter(m => m.rightTriceps != null).map(m => ({ date: m.date, value: m.rightTriceps! })),
    leftForearm: metrics.filter(m => m.leftForearm != null).map(m => ({ date: m.date, value: m.leftForearm! })),
    rightForearm: metrics.filter(m => m.rightForearm != null).map(m => ({ date: m.date, value: m.rightForearm! })),
    leftThigh: metrics.filter(m => m.leftThigh != null).map(m => ({ date: m.date, value: m.leftThigh! })),
    rightThigh: metrics.filter(m => m.rightThigh != null).map(m => ({ date: m.date, value: m.rightThigh! })),
    leftCalf: metrics.filter(m => m.leftCalf != null).map(m => ({ date: m.date, value: m.leftCalf! })),
    rightCalf: metrics.filter(m => m.rightCalf != null).map(m => ({ date: m.date, value: m.rightCalf! })),
  };

  res.json(GetBodyProgressResponse.parse({
    weightHistory,
    bodyFatHistory,
    measurements,
  }));
});

router.get("/body-metrics", async (req, res): Promise<void> => {
  const query = ListBodyMetricsQueryParams.safeParse(req.query);
  if (!query.success) {
    res.status(400).json({ error: query.error.message });
    return;
  }

  const limit = query.data.limit ?? 50;
  const metrics = await db.select().from(bodyMetricsTable)
    .where(eq(bodyMetricsTable.userId, req.appUser!.clerkUserId))
    .orderBy(asc(bodyMetricsTable.date)).limit(limit);

  res.json(ListBodyMetricsResponse.parse(metrics.map(mapMetric)));
});

router.post("/body-metrics", async (req, res): Promise<void> => {
  const parsed = CreateBodyMetricBody.safeParse(req.body);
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

  const [metric] = await db.insert(bodyMetricsTable).values({
    userId,
    date: (parsed.data.date ?? new Date().toISOString()).split("T")[0],
    programId: parsed.data.programId ?? null,
    weight: parsed.data.weight ?? null,
    bodyFat: parsed.data.bodyFat ?? null,
    chest: parsed.data.chest ?? null,
    neck: parsed.data.neck ?? null,
    waist: parsed.data.waist ?? null,
    hips: parsed.data.hips ?? null,
    shoulders: parsed.data.shoulders ?? null,
    leftBiceps: parsed.data.leftBiceps ?? null,
    rightBiceps: parsed.data.rightBiceps ?? null,
    leftTriceps: parsed.data.leftTriceps ?? null,
    rightTriceps: parsed.data.rightTriceps ?? null,
    leftForearm: parsed.data.leftForearm ?? null,
    rightForearm: parsed.data.rightForearm ?? null,
    leftArm: parsed.data.leftArm ?? null,
    rightArm: parsed.data.rightArm ?? null,
    leftThigh: parsed.data.leftThigh ?? null,
    rightThigh: parsed.data.rightThigh ?? null,
    leftCalf: parsed.data.leftCalf ?? null,
    rightCalf: parsed.data.rightCalf ?? null,
    notes: parsed.data.notes ?? null,
  }).returning();

  res.status(201).json(mapMetric(metric));
});

router.patch("/body-metrics/:id", async (req, res): Promise<void> => {
  const params = UpdateBodyMetricParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const parsed = UpdateBodyMetricBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  if (parsed.data.programId != null) {
    const [program] = await db.select({ id: programsTable.id }).from(programsTable).where(and(
      eq(programsTable.id, parsed.data.programId),
      eq(programsTable.userId, req.appUser!.clerkUserId),
    ));
    if (!program) {
      res.status(404).json({ error: "Program not found" });
      return;
    }
  }

  const updateData: Record<string, unknown> = {};
  const fields = ["programId", "weight", "bodyFat", "chest", "neck", "waist", "hips", "shoulders", "leftBiceps", "rightBiceps", "leftTriceps", "rightTriceps", "leftForearm", "rightForearm", "leftArm", "rightArm", "leftThigh", "rightThigh", "leftCalf", "rightCalf", "notes"] as const;
  for (const field of fields) {
    if ((parsed.data as Record<string, unknown>)[field] !== undefined) {
      updateData[field] = (parsed.data as Record<string, unknown>)[field];
    }
  }

  const [metric] = await db.update(bodyMetricsTable).set(updateData).where(and(
    eq(bodyMetricsTable.id, params.data.id),
    eq(bodyMetricsTable.userId, req.appUser!.clerkUserId),
  )).returning();
  if (!metric) {
    res.status(404).json({ error: "Body metric not found" });
    return;
  }

  res.json(mapMetric(metric));
});

router.delete("/body-metrics/:id", async (req, res): Promise<void> => {
  const params = DeleteBodyMetricParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [metric] = await db.delete(bodyMetricsTable).where(and(
    eq(bodyMetricsTable.id, params.data.id),
    eq(bodyMetricsTable.userId, req.appUser!.clerkUserId),
  )).returning();
  if (!metric) {
    res.status(404).json({ error: "Body metric not found" });
    return;
  }

  res.sendStatus(204);
});

export default router;
