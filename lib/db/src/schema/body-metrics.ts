import { pgTable, serial, text, real, timestamp, integer } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { programsTable } from "./programs";

export const bodyMetricsTable = pgTable("body_metrics", {
  id: serial("id").primaryKey(),
  userId: text("user_id"),
  date: text("date").notNull(),
  programId: integer("program_id").references(() => programsTable.id, { onDelete: "set null" }),
  weight: real("weight"),
  bodyFat: real("body_fat"),
  chest: real("chest"),
  neck: real("neck"),
  waist: real("waist"),
  hips: real("hips"),
  shoulders: real("shoulders"),
  leftBiceps: real("left_biceps"),
  rightBiceps: real("right_biceps"),
  leftTriceps: real("left_triceps"),
  rightTriceps: real("right_triceps"),
  leftForearm: real("left_forearm"),
  rightForearm: real("right_forearm"),
  leftArm: real("left_arm"),
  rightArm: real("right_arm"),
  leftThigh: real("left_thigh"),
  rightThigh: real("right_thigh"),
  leftCalf: real("left_calf"),
  rightCalf: real("right_calf"),
  notes: text("notes"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const insertBodyMetricSchema = createInsertSchema(bodyMetricsTable).omit({ id: true, createdAt: true });
export type InsertBodyMetric = z.infer<typeof insertBodyMetricSchema>;
export type BodyMetric = typeof bodyMetricsTable.$inferSelect;
