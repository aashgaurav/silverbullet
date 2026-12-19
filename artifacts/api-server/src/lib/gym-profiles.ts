import { and, asc, eq, inArray, ne, sql } from "drizzle-orm";
import type { GymEquipmentItemInput, GymProfileInput, GymProfileUpdate } from "@workspace/api-zod";
import { db, gymEquipmentItemsTable, gymProfilesTable } from "@workspace/db";

export class GymProfileNotFoundError extends Error {
  constructor() {
    super("Gym profile not found");
    this.name = "GymProfileNotFoundError";
  }
}

export class GymProfileConflictError extends Error {
  constructor(message = "A gym profile with that name already exists.") {
    super(message);
    this.name = "GymProfileConflictError";
  }
}

function isUniqueViolation(error: unknown): boolean {
  let current = error;
  while (typeof current === "object" && current !== null) {
    if ("code" in current && current.code === "23505") return true;
    current = "cause" in current ? current.cause : null;
  }
  return false;
}

function normalizeItems(items: GymEquipmentItemInput[]) {
  return items.map((item) => ({
    equipmentType: item.equipmentType,
    label: item.label.trim(),
    quantity: item.quantity,
    weightKg: item.weightKg,
    details: item.details?.trim() || null,
  }));
}

async function getProfile(userId: string, profileId: number) {
  const [profile] = await db.select({
    id: gymProfilesTable.id,
    name: gymProfilesTable.name,
    isDefault: gymProfilesTable.isDefault,
  }).from(gymProfilesTable).where(
    and(eq(gymProfilesTable.id, profileId), eq(gymProfilesTable.userId, userId)),
  ).limit(1);

  if (!profile) return null;

  const equipmentItems = await db.select({
    id: gymEquipmentItemsTable.id,
    equipmentType: gymEquipmentItemsTable.equipmentType,
    label: gymEquipmentItemsTable.label,
    quantity: gymEquipmentItemsTable.quantity,
    weightKg: gymEquipmentItemsTable.weightKg,
    details: gymEquipmentItemsTable.details,
  }).from(gymEquipmentItemsTable)
    .where(eq(gymEquipmentItemsTable.profileId, profileId))
    .orderBy(asc(gymEquipmentItemsTable.id));

  return { ...profile, equipmentItems };
}

export async function listGymProfilesForUser(userId: string) {
  const profiles = await db.select({
    id: gymProfilesTable.id,
    name: gymProfilesTable.name,
    isDefault: gymProfilesTable.isDefault,
  }).from(gymProfilesTable)
    .where(eq(gymProfilesTable.userId, userId))
    .orderBy(asc(gymProfilesTable.id));

  if (profiles.length === 0) return [];

  const equipmentItems = await db.select({
    id: gymEquipmentItemsTable.id,
    profileId: gymEquipmentItemsTable.profileId,
    equipmentType: gymEquipmentItemsTable.equipmentType,
    label: gymEquipmentItemsTable.label,
    quantity: gymEquipmentItemsTable.quantity,
    weightKg: gymEquipmentItemsTable.weightKg,
    details: gymEquipmentItemsTable.details,
  }).from(gymEquipmentItemsTable)
    .where(inArray(gymEquipmentItemsTable.profileId, profiles.map((profile) => profile.id)))
    .orderBy(asc(gymEquipmentItemsTable.id));

  type PublicEquipmentItem = Omit<(typeof equipmentItems)[number], "profileId">;
  const itemsByProfile = new Map<number, PublicEquipmentItem[]>();
  for (const item of equipmentItems) {
    const { profileId, ...publicItem } = item;
    const current = itemsByProfile.get(profileId) ?? [];
    current.push(publicItem);
    itemsByProfile.set(profileId, current);
  }

  return profiles.map((profile) => ({
    ...profile,
    equipmentItems: itemsByProfile.get(profile.id) ?? [],
  }));
}

export async function createGymProfileForUser(userId: string, input: GymProfileInput) {
  const name = input.name.trim();
  const items = normalizeItems(input.equipmentItems);

  try {
    const [profile] = await db.transaction(async (tx) => {
      if (input.isDefault) {
        await tx.update(gymProfilesTable)
          .set({ isDefault: false, updatedAt: new Date() })
          .where(eq(gymProfilesTable.userId, userId));
      }

      const [created] = await tx.insert(gymProfilesTable).values({
        userId,
        name,
        isDefault: input.isDefault ?? false,
      }).returning({
        id: gymProfilesTable.id,
      });

      if (items.length > 0) {
        await tx.insert(gymEquipmentItemsTable).values(
          items.map((item) => ({ ...item, profileId: created.id })),
        );
      }
      return [created];
    });

    const result = await getProfile(userId, profile.id);
    if (!result) throw new GymProfileNotFoundError();
    return result;
  } catch (error) {
    if (isUniqueViolation(error)) throw new GymProfileConflictError();
    throw error;
  }
}

export async function updateGymProfileForUser(
  userId: string,
  profileId: number,
  input: GymProfileUpdate,
) {
  const name = input.name?.trim();
  const items = input.equipmentItems === undefined ? undefined : normalizeItems(input.equipmentItems);

  try {
    await db.transaction(async (tx) => {
      const [existing] = await tx.select({
        id: gymProfilesTable.id,
        name: gymProfilesTable.name,
      }).from(gymProfilesTable).where(
        and(eq(gymProfilesTable.id, profileId), eq(gymProfilesTable.userId, userId)),
      ).limit(1);
      if (!existing) throw new GymProfileNotFoundError();

      if (name !== undefined) {
        const [duplicate] = await tx.select({ id: gymProfilesTable.id })
          .from(gymProfilesTable)
          .where(and(
            eq(gymProfilesTable.userId, userId),
            sql`lower(${gymProfilesTable.name}) = lower(${name})`,
            ne(gymProfilesTable.id, profileId),
          ))
          .limit(1);
        if (duplicate) throw new GymProfileConflictError();
      }

      if (input.isDefault === true) {
        await tx.update(gymProfilesTable)
          .set({ isDefault: false, updatedAt: new Date() })
          .where(eq(gymProfilesTable.userId, userId));
      }

      const update: Partial<typeof gymProfilesTable.$inferInsert> = { updatedAt: new Date() };
      if (name !== undefined) update.name = name;
      if (input.isDefault !== undefined) update.isDefault = input.isDefault;

      await tx.update(gymProfilesTable)
        .set(update)
        .where(and(eq(gymProfilesTable.id, profileId), eq(gymProfilesTable.userId, userId)));

      if (items !== undefined) {
        await tx.delete(gymEquipmentItemsTable)
          .where(eq(gymEquipmentItemsTable.profileId, profileId));
        if (items.length > 0) {
          await tx.insert(gymEquipmentItemsTable).values(
            items.map((item) => ({ ...item, profileId })),
          );
        }
      }
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw new GymProfileConflictError();
    throw error;
  }

  const result = await getProfile(userId, profileId);
  if (!result) throw new GymProfileNotFoundError();
  return result;
}

export async function deleteGymProfileForUser(userId: string, profileId: number): Promise<void> {
  const [deleted] = await db.delete(gymProfilesTable).where(
    and(eq(gymProfilesTable.id, profileId), eq(gymProfilesTable.userId, userId)),
  ).returning({ id: gymProfilesTable.id });

  if (!deleted) throw new GymProfileNotFoundError();
}
