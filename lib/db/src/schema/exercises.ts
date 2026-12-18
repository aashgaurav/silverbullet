import { pgTable, serial, text, boolean, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const exercisesTable = pgTable("exercises", {
  id: serial("id").primaryKey(),
  userId: text("user_id"),
  name: text("name").notNull(),
  muscleGroup: text("muscle_group").notNull(),
  targetMuscleGroup: text("target_muscle_group"),
  category: text("category").notNull(),
  primaryExerciseClassification: text("primary_exercise_classification"),
  difficultyLevel: text("difficulty_level"),
  modality: text("modality").notNull().default("strength"),
  secondaryMuscles: text("secondary_muscles").array().notNull().default([]),
  equipment: text("equipment"),
  primaryEquipment: text("primary_equipment"),
  notes: text("notes"),
  videoUrl: text("video_url"),
  isCustom: boolean("is_custom").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const insertExerciseSchema = createInsertSchema(exercisesTable).omit({ id: true, createdAt: true });
export type InsertExercise = z.infer<typeof insertExerciseSchema>;
export type Exercise = typeof exercisesTable.$inferSelect;
