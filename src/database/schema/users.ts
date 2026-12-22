import { integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import type { UserRole } from "../../shared/types/database.types.ts";
import { primaryId, timestamps } from "./columns.ts";

/**
 * Accounts: login credentials, Google identity and account status.
 */
export const users = sqliteTable(
  "users",
  {
    ...primaryId,
    email: text("email").notNull(),
    passwordHash: text("password_hash"),
    googleId: text("google_id"),
    isEmailVerified: integer("is_email_verified", { mode: "boolean" }).notNull().default(false),
    emailVerifiedAt: integer("email_verified_at", { mode: "timestamp_ms" }),
    profileImageUrl: text("profile_image_url").notNull().default("/images/default.svg"),
    role: text("role").$type<UserRole>().notNull().default("USER"),
    isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("uq_users_email").on(table.email),
    uniqueIndex("uq_users_google_id").on(table.googleId),
  ]
);

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
