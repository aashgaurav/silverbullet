import type { NextFunction, Request, Response } from "express";
import { getAuth } from "@clerk/express";
import { and, eq } from "drizzle-orm";
import { appUsersTable, db, type AppUser } from "@workspace/db";

declare global {
  namespace Express {
    interface Request {
      appUser?: AppUser;
    }
  }
}

export async function requireAppAccess(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const { userId } = getAuth(req);
  if (!userId) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }

  const [account] = await db
    .select()
    .from(appUsersTable)
    .where(and(eq(appUsersTable.clerkUserId, userId), eq(appUsersTable.active, true)))
    .limit(1);

  if (!account) {
    res.status(403).json({ error: "Account access has not been granted" });
    return;
  }

  req.appUser = account;
  next();
}

export function requireAdmin(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  if (req.appUser?.role !== "admin") {
    res.status(403).json({ error: "Administrator access required" });
    return;
  }
  next();
}
