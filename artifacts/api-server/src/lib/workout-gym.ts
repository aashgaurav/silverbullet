import { and, eq } from "drizzle-orm";
import { db, gymProfilesTable } from "@workspace/db";

export async function getOwnedWorkoutGym(userId: string, gymProfileId: number) {
  const [gym] = await db
    .select({ id: gymProfilesTable.id, name: gymProfilesTable.name })
    .from(gymProfilesTable)
    .where(and(
      eq(gymProfilesTable.id, gymProfileId),
      eq(gymProfilesTable.userId, userId),
    ));

  return gym ?? null;
}
