import { desc } from "drizzle-orm";
import { getDb } from "../../database/client.ts";
import { runQuery } from "../../database/run-query.ts";
import { posts, type NewPost } from "../../database/schema/index.ts";
import type { IPost } from "../../shared/types/database.types.ts";

/**
 * Repository layer for community feed posts.
 */

/**
 * Create a new post.
 */
export async function create(data: NewPost): Promise<IPost> {
  const [post] = await runQuery(getDb().insert(posts).values(data).returning());
  return post;
}

/**
 * Find the newest posts.
 */
export async function findRecent(limit: number): Promise<IPost[]> {
  return runQuery(getDb().select().from(posts).orderBy(desc(posts.createdAt), desc(posts._id)).limit(limit));
}

const postRepository = {
  create,
  findRecent,
};

export default postRepository;
