import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import type { PostType } from "../../shared/types/database.types.ts";
import { primaryId, timestamps } from "./columns.ts";

/**
 * Community feed posts. CoverImageUrl and StartupName keep their capital
 * letters in code to match the existing IPost type.
 */
export const posts = sqliteTable(
  "posts",
  {
    ...primaryId,
    title: text("title").notNull(),
    postType: text("post_type").$type<PostType>().notNull().default("Update"),
    body: text("body").notNull(),
    CoverImageUrl: text("cover_image_url"),
    profileImageUrl: text("profile_image_url").notNull(),
    StartupName: text("startup_name").notNull(),
    time: integer("time", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
    likesCount: integer("likes_count").notNull().default(0),
    commentsCount: integer("comments_count").notNull().default(0),
    ...timestamps,
  },
  (table) => [index("idx_posts_created_at").on(table.createdAt)]
);

export type Post = typeof posts.$inferSelect;
export type NewPost = typeof posts.$inferInsert;
