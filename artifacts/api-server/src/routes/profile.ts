import { Router, type IRouter } from "express";
import { db, profileTable } from "@workspace/db";
import {
  UpdateProfileBody,
  GetProfileResponse,
} from "@workspace/api-zod";

const router: IRouter = Router();

async function ensureProfile() {
  const [existing] = await db.select().from(profileTable).limit(1);
  if (existing) return existing;

  const [created] = await db.insert(profileTable).values({
    name: "User",
    dailyCalorieGoal: 2000,
    proteinGoal: 150,
    carbsGoal: 200,
    fatGoal: 65,
    unitSystem: "metric",
    theme: "system",
  }).returning();
  return created;
}

router.get("/profile", async (_req, res): Promise<void> => {
  const profile = await ensureProfile();

  res.json(GetProfileResponse.parse({
    id: profile.id,
    name: profile.name,
    age: profile.age ?? null,
    gender: profile.gender ?? null,
    heightCm: profile.heightCm ?? null,
    weightGoal: profile.weightGoal ?? null,
    dailyCalorieGoal: profile.dailyCalorieGoal,
    proteinGoal: profile.proteinGoal,
    carbsGoal: profile.carbsGoal,
    fatGoal: profile.fatGoal,
    unitSystem: profile.unitSystem as "metric" | "imperial",
    theme: profile.theme as "light" | "dark" | "system",
  }));
});

router.patch("/profile", async (req, res): Promise<void> => {
  const parsed = UpdateProfileBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const existing = await ensureProfile();
  const updateData: Record<string, unknown> = { updatedAt: new Date() };
  const fields = ["name", "age", "gender", "heightCm", "weightGoal", "dailyCalorieGoal", "proteinGoal", "carbsGoal", "fatGoal", "unitSystem", "theme"] as const;
  for (const field of fields) {
    if ((parsed.data as Record<string, unknown>)[field] !== undefined) {
      updateData[field] = (parsed.data as Record<string, unknown>)[field];
    }
  }

  const { eq } = await import("drizzle-orm");
  const [profile] = await db.update(profileTable).set(updateData).where(eq(profileTable.id, existing.id)).returning();

  res.json(GetProfileResponse.parse({
    id: profile.id,
    name: profile.name,
    age: profile.age ?? null,
    gender: profile.gender ?? null,
    heightCm: profile.heightCm ?? null,
    weightGoal: profile.weightGoal ?? null,
    dailyCalorieGoal: profile.dailyCalorieGoal,
    proteinGoal: profile.proteinGoal,
    carbsGoal: profile.carbsGoal,
    fatGoal: profile.fatGoal,
    unitSystem: profile.unitSystem as "metric" | "imperial",
    theme: profile.theme as "light" | "dark" | "system",
  }));
});

export default router;
