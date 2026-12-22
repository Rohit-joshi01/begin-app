import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import type {
  IOpenRole,
  IStartupInvitation,
  IStartupLinks,
  IStartupMilestone,
  StartupStage,
  StartupVisibility,
} from "../../shared/types/database.types.ts";
import { primaryId, timestamps, type JsonItem } from "./columns.ts";
import { users } from "./users.ts";

/**
 * Campus startups with their pitch, open roles, invitations and milestones.
 */
export const startups = sqliteTable(
  "startups",
  {
    ...primaryId,
    // An account that still owns a startup can't be deleted, so a team never
    // loses its startup by accident. Transfer the ownership first.
    ownerId: text("owner_id")
      .notNull()
      .references(() => users._id, { onDelete: "restrict" }),
    name: text("name").notNull(),
    pitch: text("pitch").notNull(),
    problem: text("problem").notNull().default(""),
    solution: text("solution").notNull().default(""),
    industryTags: text("industry_tags", { mode: "json" }).$type<string[]>().notNull().default([]),
    stage: text("stage").$type<StartupStage>().notNull().default("Idea"),
    visibility: text("visibility").$type<StartupVisibility>().notNull().default("PUBLIC"),
    links: text("links", { mode: "json" })
      .$type<IStartupLinks>()
      .notNull()
      .default({ website: "", demo: "", github: "", pitchDeck: "" }),
    invitations: text("invitations", { mode: "json" })
      .$type<JsonItem<IStartupInvitation>[]>()
      .notNull()
      .default([]),
    openRoles: text("open_roles", { mode: "json" }).$type<JsonItem<IOpenRole>[]>().notNull().default([]),
    milestones: text("milestones", { mode: "json" })
      .$type<JsonItem<IStartupMilestone>[]>()
      .notNull()
      .default([]),
    isArchived: integer("is_archived", { mode: "boolean" }).notNull().default(false),
    archivedAt: integer("archived_at", { mode: "timestamp_ms" }),
    ...timestamps,
  },
  (table) => [
    index("idx_startups_owner_id").on(table.ownerId),
    index("idx_startups_created_at").on(table.createdAt),
  ]
);

/**
 * Who is on which startup team. Replaces both Startup.teamMembers and
 * Profile.linkedStartups, which used to hold the same facts twice.
 */
export const startupMembers = sqliteTable(
  "startup_members",
  {
    ...primaryId,
    startupId: text("startup_id")
      .notNull()
      .references(() => startups._id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users._id, { onDelete: "cascade" }),
    role: text("role").notNull().default("Team Member"),
    joinedDate: integer("joined_date", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => [
    uniqueIndex("uq_startup_members_startup_user").on(table.startupId, table.userId),
    index("idx_startup_members_user_id").on(table.userId),
  ]
);

export type Startup = typeof startups.$inferSelect;
export type NewStartup = typeof startups.$inferInsert;
export type StartupMember = typeof startupMembers.$inferSelect;
export type NewStartupMember = typeof startupMembers.$inferInsert;
