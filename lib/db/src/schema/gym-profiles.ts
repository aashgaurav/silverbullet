import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  pgTable,
  real,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const gymProfilesTable = pgTable("gym_profiles", {
  id: serial("id").primaryKey(),
  userId: text("user_id").notNull(),
  name: text("name").notNull(),
  isDefault: boolean("is_default").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
}, (table) => [
  uniqueIndex("gym_profiles_user_name_unique").on(table.userId, sql`lower(${table.name})`),
  uniqueIndex("gym_profiles_one_default_per_user").on(table.userId).where(sql`${table.isDefault} = true`),
]);

export const gymEquipmentItemsTable = pgTable("gym_equipment_items", {
  id: serial("id").primaryKey(),
  profileId: integer("profile_id").notNull().references(() => gymProfilesTable.id, { onDelete: "cascade" }),
  equipmentType: text("equipment_type").notNull(),
  label: text("label").notNull(),
  quantity: integer("quantity").notNull().default(1),
  weightKg: real("weight_kg"),
  details: text("details"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index("gym_equipment_items_profile_id_idx").on(table.profileId),
]);

export const insertGymProfileSchema = createInsertSchema(gymProfilesTable).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});
export type InsertGymProfile = z.infer<typeof insertGymProfileSchema>;
export type GymProfile = typeof gymProfilesTable.$inferSelect;

export const insertGymEquipmentItemSchema = createInsertSchema(gymEquipmentItemsTable).omit({
  id: true,
  createdAt: true,
});
export type InsertGymEquipmentItem = z.infer<typeof insertGymEquipmentItemSchema>;
export type GymEquipmentItem = typeof gymEquipmentItemsTable.$inferSelect;
