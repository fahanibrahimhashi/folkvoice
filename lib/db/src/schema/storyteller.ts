import { integer, pgTable, text, timestamp, uuid, varchar } from "drizzle-orm/pg-core";

export const storytellerTable = pgTable("storyteller", {
  id: integer("id").primaryKey(),
  photoFilename: text("photo_filename").notNull(),
  updatedBy: varchar("updated_by").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const portraitUploadsTable = pgTable("portrait_uploads", {
  id: uuid("id").primaryKey(),
  userId: varchar("user_id").notNull(),
  contentType: text("content_type").notNull(),
  size: integer("size").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});

export const videoJobsTable = pgTable("video_jobs", {
  id: uuid("id").primaryKey(),
  dedupeKey: text("dedupe_key").notNull().unique(),
  veedJobId: uuid("veed_job_id"),
  status: text("status").notNull().default("PROCESSING"),
  audioFilename: text("audio_filename").notNull(),
  photoFilename: text("photo_filename").notNull(),
  videoFilename: text("video_filename"),
  error: text("error"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  pollAfter: timestamp("poll_after", { withTimezone: true }).notNull().defaultNow(),
});
