import { pgTable, serial, text, integer, boolean, timestamp, jsonb } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const programsTable = pgTable("programs", {
  id: serial("id").primaryKey(),
  userId: text("user_id"),
  name: text("name").notNull(),
  description: text("description"),
  daysPerWeek: integer("days_per_week").notNull().default(3),
  isActive: boolean("is_active").notNull().default(false),
  goal: text("goal"),
  mesocycleWeeks: integer("mesocycle_weeks"),
  exerciseVariety: text("exercise_variety"),
  sessionMinutes: integer("session_minutes"),
  equipmentContext: jsonb("equipment_context"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const routinesTable = pgTable("routines", {
  id: serial("id").primaryKey(),
  userId: text("user_id"),
  programId: integer("program_id").references(() => programsTable.id, { onDelete: "set null" }),
  name: text("name").notNull(),
  dayOfWeek: text("day_of_week"),
  exercises: jsonb("exercises").notNull().default([]),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const insertProgramSchema = createInsertSchema(programsTable).omit({ id: true, createdAt: true });
export const insertRoutineSchema = createInsertSchema(routinesTable).omit({ id: true, createdAt: true });
export type InsertProgram = z.infer<typeof insertProgramSchema>;
export type InsertRoutine = z.infer<typeof insertRoutineSchema>;
export type Program = typeof programsTable.$inferSelect;
export type Routine = typeof routinesTable.$inferSelect;
