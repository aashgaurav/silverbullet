import { pgTable, serial, text, integer, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

export const bodyPhotosTable = pgTable("body_photos", {
  id: serial("id").primaryKey(),
  ownerId: text("owner_id").notNull(),
  objectPath: text("object_path").notNull(),
  takenAt: timestamp("taken_at", { withTimezone: true }).notNull(),
  place: text("place"),
  comments: text("comments"),
  contentType: text("content_type").notNull(),
  sizeBytes: integer("size_bytes").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [uniqueIndex("body_photos_object_path_unique").on(table.objectPath)]);

export const bodyPhotoUploadIntentsTable = pgTable("body_photo_upload_intents", {
  id: uuid("id").defaultRandom().primaryKey(),
  ownerId: text("owner_id").notNull(),
  objectPath: text("object_path").notNull(),
  contentType: text("content_type").notNull(),
  expectedSizeBytes: integer("expected_size_bytes").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [uniqueIndex("body_photo_upload_intents_object_path_unique").on(table.objectPath)]);

export const profilePhotoUploadIntentsTable = pgTable("profile_photo_upload_intents", {
  id: uuid("id").defaultRandom().primaryKey(),
  ownerId: text("owner_id").notNull(),
  objectPath: text("object_path").notNull(),
  contentType: text("content_type").notNull(),
  expectedSizeBytes: integer("expected_size_bytes").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [uniqueIndex("profile_photo_upload_intents_object_path_unique").on(table.objectPath)]);

export type BodyPhoto = typeof bodyPhotosTable.$inferSelect;
export type BodyPhotoUploadIntent = typeof bodyPhotoUploadIntentsTable.$inferSelect;
export type ProfilePhotoUploadIntent = typeof profilePhotoUploadIntentsTable.$inferSelect;
