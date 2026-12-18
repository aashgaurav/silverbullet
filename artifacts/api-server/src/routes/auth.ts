import { Router, type IRouter } from "express";
import { clerkClient, getAuth } from "@clerk/express";
import { and, eq, isNull } from "drizzle-orm";
import {
  appUsersTable,
  bodyMetricsTable,
  db,
  exercisesTable,
  foodsTable,
  nutritionLogsTable,
  profileTable,
  programsTable,
  routinesTable,
  workoutsTable,
} from "@workspace/db";
import type { Request } from "express";

const router: IRouter = Router();

async function claimLegacyRecords(userId: string): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.update(profileTable).set({ userId }).where(isNull(profileTable.userId));
    await tx.update(programsTable).set({ userId }).where(isNull(programsTable.userId));
    await tx.update(routinesTable).set({ userId }).where(isNull(routinesTable.userId));
    await tx.update(workoutsTable).set({ userId }).where(isNull(workoutsTable.userId));
    await tx.update(nutritionLogsTable).set({ userId }).where(isNull(nutritionLogsTable.userId));
    await tx.update(bodyMetricsTable).set({ userId }).where(isNull(bodyMetricsTable.userId));
    await tx.update(exercisesTable).set({ userId }).where(
      and(isNull(exercisesTable.userId), eq(exercisesTable.isCustom, true)),
    );
    await tx.update(foodsTable).set({ userId }).where(
      and(isNull(foodsTable.userId), eq(foodsTable.isCustom, true)),
    );
  });
}

async function bootstrapInitialAdmin(userId: string) {
  const configuredEmail = process.env.INITIAL_ADMIN_EMAIL?.trim().toLowerCase();
  if (!configuredEmail) return null;

  const clerkUser = await clerkClient.users.getUser(userId);
  const primaryEmail = clerkUser.primaryEmailAddress;
  const email = primaryEmail?.emailAddress.trim().toLowerCase() ?? null;
  if (!email || email !== configuredEmail || primaryEmail?.verification?.status !== "verified") {
    return null;
  }

  const [existing] = await db
    .select()
    .from(appUsersTable)
    .where(eq(appUsersTable.clerkUserId, userId))
    .limit(1);

  if (!existing) {
    await db
      .insert(appUsersTable)
      .values({ clerkUserId: userId, email, role: "admin", active: true })
      .onConflictDoNothing({ target: appUsersTable.clerkUserId });
  } else if (existing.active && existing.role !== "admin") {
    await db.update(appUsersTable)
      .set({ email, role: "admin" })
      .where(eq(appUsersTable.clerkUserId, userId));
  }

  const [account] = await db
    .select()
    .from(appUsersTable)
    .where(and(eq(appUsersTable.clerkUserId, userId), eq(appUsersTable.active, true)))
    .limit(1);

  if (account?.role === "admin") {
    await claimLegacyRecords(userId);
    return account;
  }
  return null;
}

router.get("/auth/me", async (req: Request, res): Promise<void> => {
  const { userId } = getAuth(req);
  if (!userId) {
    res.json({ userId: "", email: null, role: null, allowed: false });
    return;
  }

  const accountRows = await db
    .select()
    .from(appUsersTable)
    .where(eq(appUsersTable.clerkUserId, userId))
    .limit(1);
  let account: typeof appUsersTable.$inferSelect | undefined = accountRows[0];

  if (!account) {
    account = (await bootstrapInitialAdmin(userId)) ?? undefined;
  } else if (
    account.active &&
    account.role !== "admin" &&
    account.email?.trim().toLowerCase() === process.env.INITIAL_ADMIN_EMAIL?.trim().toLowerCase()
  ) {
    account = (await bootstrapInitialAdmin(userId)) ?? account;
  }

  if (account?.active && account.role === "admin") {
    await claimLegacyRecords(userId);
  }

  res.json({
    userId,
    email: account?.email ?? null,
    role: account?.active ? account.role : null,
    allowed: Boolean(account?.active),
  });
});

export default router;
