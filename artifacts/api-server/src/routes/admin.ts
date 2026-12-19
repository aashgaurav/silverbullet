import { Router, type IRouter } from "express";
import { clerkClient } from "@clerk/express";
import { and, asc, eq } from "drizzle-orm";
import { db, appUsersTable } from "@workspace/db";
import { AddManagedUserBody, ListManagedUsersResponseItem } from "@workspace/api-zod";
import { requireAdmin } from "../middlewares/access";

const router: IRouter = Router();
router.use("/admin", requireAdmin);

function serializeUser(user: typeof appUsersTable.$inferSelect) {
  return ListManagedUsersResponseItem.parse({
    clerkUserId: user.clerkUserId,
    email: user.email,
    role: user.role,
    active: user.active,
    createdAt: user.createdAt.toISOString(),
  });
}

router.get("/admin/users", async (_req, res): Promise<void> => {
  const users = await db.select().from(appUsersTable).orderBy(asc(appUsersTable.createdAt));
  res.json(users.map(serializeUser));
});

router.post("/admin/users", async (req, res): Promise<void> => {
  const parsed = AddManagedUserBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  let clerkUser;
  try {
    clerkUser = await clerkClient.users.getUser(parsed.data.clerkUserId);
  } catch {
    res.status(404).json({ error: "Clerk user ID not found" });
    return;
  }

  const email = clerkUser.primaryEmailAddress?.emailAddress?.trim().toLowerCase();
  if (!email) {
    res.status(400).json({ error: "This account does not have a primary email address" });
    return;
  }

  const [existing] = await db.select().from(appUsersTable)
    .where(eq(appUsersTable.clerkUserId, parsed.data.clerkUserId))
    .limit(1);
  if (existing?.role === "admin") {
    res.status(409).json({ error: "Administrator access is managed separately" });
    return;
  }

  const [user] = existing
    ? await db.update(appUsersTable)
      .set({ email, active: true, revokedAt: null, createdBy: req.appUser?.clerkUserId ?? null })
      .where(and(eq(appUsersTable.clerkUserId, parsed.data.clerkUserId), eq(appUsersTable.role, "user")))
      .returning()
    : await db.insert(appUsersTable)
      .values({
        clerkUserId: parsed.data.clerkUserId,
        email,
        role: "user",
        active: true,
        createdBy: req.appUser?.clerkUserId ?? null,
      })
      .returning();

  if (!user) {
    res.status(409).json({ error: "Could not grant access to this account" });
    return;
  }

  res.status(201).json(serializeUser(user));
});

router.patch("/admin/users/:clerkUserId/revoke", async (req, res): Promise<void> => {
  const clerkUserId = req.params.clerkUserId;
  if (!clerkUserId || typeof clerkUserId !== "string") {
    res.status(400).json({ error: "A Clerk user ID is required" });
    return;
  }
  if (clerkUserId === req.appUser?.clerkUserId) {
    res.status(409).json({ error: "You cannot revoke your own administrator access" });
    return;
  }

  const [user] = await db.update(appUsersTable)
    .set({ active: false, revokedAt: new Date() })
    .where(and(
      eq(appUsersTable.clerkUserId, clerkUserId),
      eq(appUsersTable.role, "user"),
      eq(appUsersTable.active, true),
    ))
    .returning();
  if (!user) {
    res.status(404).json({ error: "Active user account not found" });
    return;
  }

  res.sendStatus(204);
});

export default router;
