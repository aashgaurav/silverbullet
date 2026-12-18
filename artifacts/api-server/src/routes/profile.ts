import { Router, type IRouter } from "express";
import { db, profileTable } from "@workspace/db";
import { calculateAge } from "@workspace/body-composition";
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
    defaultSets: 3,
    defaultReps: 10,
    defaultRestSeconds: 90,
  }).returning();
  return created;
}

function serializeProfile(profile: typeof profileTable.$inferSelect) {
  const birthDate = profile.dateOfBirth;
  const calculatedAge = birthDate ? calculateAge(birthDate) : profile.age ?? null;
  return {
    id: profile.id,
    name: profile.name,
    age: calculatedAge,
    dateOfBirth: birthDate ?? null,
    biologicalSex: profile.biologicalSex === "male" || profile.biologicalSex === "female" ? profile.biologicalSex : null,
    gender: profile.gender ?? null,
    heightCm: profile.heightCm ?? null,
    weightGoal: profile.weightGoal ?? null,
    dailyCalorieGoal: profile.dailyCalorieGoal,
    proteinGoal: profile.proteinGoal,
    carbsGoal: profile.carbsGoal,
    fatGoal: profile.fatGoal,
    unitSystem: profile.unitSystem as "metric" | "imperial",
    theme: profile.theme as "light" | "dark" | "system",
    defaultSets: profile.defaultSets ?? 3,
    defaultReps: profile.defaultReps ?? 10,
    defaultRestSeconds: profile.defaultRestSeconds ?? 90,
  };
}

router.get("/profile", async (_req, res): Promise<void> => {
  const profile = await ensureProfile();
  res.json(GetProfileResponse.parse(serializeProfile(profile)));
});

router.patch("/profile", async (req, res): Promise<void> => {
  const parsed = UpdateProfileBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const existing = await ensureProfile();
  const updateData: Record<string, unknown> = { updatedAt: new Date() };
  const fields = ["name", "age", "dateOfBirth", "biologicalSex", "gender", "heightCm", "weightGoal", "dailyCalorieGoal", "proteinGoal", "carbsGoal", "fatGoal", "unitSystem", "theme", "defaultSets", "defaultReps", "defaultRestSeconds"] as const;
  for (const field of fields) {
    if ((parsed.data as Record<string, unknown>)[field] !== undefined) {
      updateData[field] = (parsed.data as Record<string, unknown>)[field];
    }
  }

  const { eq } = await import("drizzle-orm");
  const [profile] = await db.update(profileTable).set(updateData).where(eq(profileTable.id, existing.id)).returning();

  res.json(GetProfileResponse.parse(serializeProfile(profile)));
});

export default router;
