import { pgTable, serial, integer, text, timestamp, jsonb, real, uniqueIndex } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { routinesTable } from "./programs";
import { gymProfilesTable } from "./gym-profiles";
import { exercisesTable } from "./exercises";

export const workoutsTable = pgTable("workouts", {
  id: serial("id").primaryKey(),
  userId: text("user_id"),
  routineId: integer("routine_id").references(() => routinesTable.id, { onDelete: "set null" }),
  gymProfileId: integer("gym_profile_id").references(() => gymProfilesTable.id, { onDelete: "set null" }),
  gymProfileName: text("gym_profile_name"),
  date: text("date").notNull(),
  durationMinutes: integer("duration_minutes"),
  notes: text("notes"),
  setup: jsonb("setup"),
  setupSegments: jsonb("setup_segments"),
  sets: jsonb("sets").notNull().default([]),
  totalVolume: real("total_volume").notNull().default(0),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const exercisePersonalRecordsTable = pgTable("exercise_personal_records", {
  id: serial("id").primaryKey(),
  userId: text("user_id").notNull(),
  exerciseId: integer("exercise_id").notNull().references(() => exercisesTable.id, { onDelete: "cascade" }),
  maxSetWeight: real("max_set_weight").notNull(),
  maxWorkoutVolume: real("max_workout_volume").notNull(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (table) => [
  uniqueIndex("exercise_personal_records_user_exercise_idx").on(table.userId, table.exerciseId),
]);

export const insertWorkoutSchema = createInsertSchema(workoutsTable).omit({ id: true, createdAt: true });
export type InsertWorkout = z.infer<typeof insertWorkoutSchema>;
export type Workout = typeof workoutsTable.$inferSelect;
export type ExercisePersonalRecord = typeof exercisePersonalRecordsTable.$inferSelect;
