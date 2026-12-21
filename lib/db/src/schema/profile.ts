import { pgTable, serial, text, integer, real, timestamp, date, uniqueIndex } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const profileTable = pgTable("profile", {
  id: serial("id").primaryKey(),
  userId: text("user_id"),
  name: text("name").notNull().default("User"),
  age: integer("age"),
  dateOfBirth: date("date_of_birth", { mode: "string" }),
  biologicalSex: text("biological_sex"),
  gender: text("gender"),
  heightCm: real("height_cm"),
  weightGoal: real("weight_goal"),
  dailyCalorieGoal: integer("daily_calorie_goal").notNull().default(2000),
  proteinGoal: integer("protein_goal").notNull().default(150),
  carbsGoal: integer("carbs_goal").notNull().default(200),
  fatGoal: integer("fat_goal").notNull().default(65),
  unitSystem: text("unit_system").notNull().default("metric"),
  weightUnit: text("weight_unit"),
  distanceUnit: text("distance_unit"),
  bodyMeasurementUnit: text("body_measurement_unit"),
  timezone: text("timezone").notNull().default("UTC"),
  theme: text("theme").notNull().default("system"),
  defaultSets: integer("default_sets").notNull().default(3),
  defaultReps: integer("default_reps").notNull().default(10),
  defaultRestSeconds: integer("default_rest_seconds").notNull().default(90),
  profileImagePath: text("profile_image_path"),
  profileImageContentType: text("profile_image_content_type"),
  profileImageSizeBytes: integer("profile_image_size_bytes"),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (table) => [uniqueIndex("profile_user_id_unique").on(table.userId)]);

export const insertProfileSchema = createInsertSchema(profileTable).omit({ id: true, updatedAt: true });
export type InsertProfile = z.infer<typeof insertProfileSchema>;
export type Profile = typeof profileTable.$inferSelect;
