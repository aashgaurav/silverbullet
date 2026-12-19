import { Router, type IRouter } from "express";
import { and, eq } from "drizzle-orm";
import { db, profileTable } from "@workspace/db";
import { calculateAge } from "@workspace/body-composition";
import {
  UpdateProfileBody,
  GetProfileResponse,
} from "@workspace/api-zod";
import { isValidIanaTimezone } from "../lib/timezone";

const router: IRouter = Router();

async function ensureProfile(userId: string) {
  const [existing] = await db.select().from(profileTable).where(eq(profileTable.userId, userId)).limit(1);
  if (existing) return existing;

  const [created] = await db.insert(profileTable).values({
    userId,
    name: "User",
    dailyCalorieGoal: 2000,
    proteinGoal: 150,
    carbsGoal: 200,
    fatGoal: 65,
    unitSystem: "metric",
    timezone: "UTC",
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
    timezone: profile.timezone || "UTC",
    theme: profile.theme as "light" | "dark" | "system",
    defaultSets: profile.defaultSets ?? 3,
    defaultReps: profile.defaultReps ?? 10,
    defaultRestSeconds: profile.defaultRestSeconds ?? 90,
  };
}

router.get("/profile", async (req, res): Promise<void> => {
  const profile = await ensureProfile(req.appUser!.clerkUserId);
  res.json(GetProfileResponse.parse(serializeProfile(profile)));
});

router.patch("/profile", async (req, res): Promise<void> => {
  const parsed = UpdateProfileBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  if (parsed.data.timezone !== undefined && !isValidIanaTimezone(parsed.data.timezone)) {
    res.status(400).json({ error: "Invalid IANA timezone. Use a valid zone such as Asia/Kolkata or America/New_York." });
    return;
  }

  const userId = req.appUser!.clerkUserId;
  const existing = await ensureProfile(userId);
  const updateData: Record<string, unknown> = { updatedAt: new Date() };
  const fields = ["name", "age", "dateOfBirth", "biologicalSex", "gender", "heightCm", "weightGoal", "dailyCalorieGoal", "proteinGoal", "carbsGoal", "fatGoal", "unitSystem", "timezone", "theme", "defaultSets", "defaultReps", "defaultRestSeconds"] as const;
  for (const field of fields) {
    if ((parsed.data as Record<string, unknown>)[field] !== undefined) {
      updateData[field] = (parsed.data as Record<string, unknown>)[field];
    }
  }

  const [profile] = await db.update(profileTable).set(updateData).where(
    and(eq(profileTable.id, existing.id), eq(profileTable.userId, userId)),
  ).returning();

  res.json(GetProfileResponse.parse(serializeProfile(profile)));
});

export default router;
