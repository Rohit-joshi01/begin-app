import { index, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import type { FollowTargetType, ShortlistItemType } from "../../shared/types/database.types.ts";
import { primaryId, timestamps } from "./columns.ts";
import { users } from "./users.ts";

/**
 * How people relate to each other and to startups: follows, saves and blocks.
 *
 * A follow or save points at a profile (USER) or a startup (STARTUP), so
 * targetId and itemId can't have a foreign key to a single table.
 */
export const follows = sqliteTable(
  "follows",
  {
    ...primaryId,
    followerId: text("follower_id")
      .notNull()
      .references(() => users._id, { onDelete: "cascade" }),
    targetType: text("target_type").$type<FollowTargetType>().notNull(),
    targetId: text("target_id").notNull(),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("uq_follows_follower_target").on(table.followerId, table.targetType, table.targetId),
    index("idx_follows_target_id").on(table.targetId),
  ]
);

/** Private bookmarks with an optional note. */
export const shortlists = sqliteTable(
  "shortlists",
  {
    ...primaryId,
    userId: text("user_id")
      .notNull()
      .references(() => users._id, { onDelete: "cascade" }),
    itemType: text("item_type").$type<ShortlistItemType>().notNull(),
    itemId: text("item_id").notNull(),
    note: text("note").notNull().default(""),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("uq_shortlists_user_item").on(table.userId, table.itemType, table.itemId),
    index("idx_shortlists_item_id").on(table.itemId),
  ]
);

/** One account blocking another. It hides both people from each other. */
export const blocks = sqliteTable(
  "blocks",
  {
    ...primaryId,
    blockerId: text("blocker_id")
      .notNull()
      .references(() => users._id, { onDelete: "cascade" }),
    blockedId: text("blocked_id")
      .notNull()
      .references(() => users._id, { onDelete: "cascade" }),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("uq_blocks_blocker_blocked").on(table.blockerId, table.blockedId),
    index("idx_blocks_blocked_id").on(table.blockedId),
  ]
);

export type Follow = typeof follows.$inferSelect;
export type NewFollow = typeof follows.$inferInsert;
export type Shortlist = typeof shortlists.$inferSelect;
export type NewShortlist = typeof shortlists.$inferInsert;
export type Block = typeof blocks.$inferSelect;
export type NewBlock = typeof blocks.$inferInsert;
