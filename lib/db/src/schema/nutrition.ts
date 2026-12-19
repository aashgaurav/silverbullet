import { pgTable, serial, text, integer, real, boolean, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const foodsTable = pgTable("foods", {
  id: serial("id").primaryKey(),
  userId: text("user_id"),
  name: text("name").notNull(),
  brand: text("brand"),
  servingSize: real("serving_size").notNull(),
  servingUnit: text("serving_unit").notNull(),
  aliases: text("aliases").array().notNull().default([]),
  dataSource: text("data_source"),
  sourceDataType: text("source_data_type"),
  sourceId: text("source_id"),
  sourceUrl: text("source_url"),
  calories: real("calories").notNull(),
  protein: real("protein").notNull(),
  carbs: real("carbs").notNull(),
  fat: real("fat").notNull(),
  fiber: real("fiber"),
  isCustom: boolean("is_custom").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (table) => [uniqueIndex("foods_source_id_unique").on(table.sourceId)]);

export const nutritionLogsTable = pgTable("nutrition_logs", {
  id: serial("id").primaryKey(),
  userId: text("user_id"),
  foodId: integer("food_id").notNull().references(() => foodsTable.id, { onDelete: "cascade" }),
  date: text("date").notNull(),
  meal: text("meal").notNull(),
  servings: real("servings").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const insertFoodSchema = createInsertSchema(foodsTable).omit({ id: true, createdAt: true });
export const insertNutritionLogSchema = createInsertSchema(nutritionLogsTable).omit({ id: true, createdAt: true });
export type InsertFood = z.infer<typeof insertFoodSchema>;
export type InsertNutritionLog = z.infer<typeof insertNutritionLogSchema>;
export type Food = typeof foodsTable.$inferSelect;
export type NutritionLog = typeof nutritionLogsTable.$inferSelect;
