import { and, eq, inArray } from "drizzle-orm";
import { getDb } from "../../database/client.ts";
import { runQuery } from "../../database/run-query.ts";
import { follows } from "../../database/schema/index.ts";
import type { FollowTargetType, IFollow } from "../../shared/types/database.types.ts";

/**
 * Repository for follows of members (USER) and startups (STARTUP).
 */

const isFollow = (followerId: string, targetType: FollowTargetType, targetId: string) =>
  and(eq(follows.followerId, followerId), eq(follows.targetType, targetType), eq(follows.targetId, targetId));

/**
 * Follow someone. Doing it twice still leaves one follow.
 */
export async function add(followerId: string, targetType: FollowTargetType, targetId: string): Promise<void> {
  await runQuery(getDb().insert(follows).values({ followerId, targetType, targetId }).onConflictDoNothing());
}

/**
 * Unfollow someone. Returns false if they weren't followed.
 */
export async function remove(followerId: string, targetType: FollowTargetType, targetId: string): Promise<boolean> {
  const removed = await runQuery(
    getDb().delete(follows).where(isFollow(followerId, targetType, targetId)).returning({ _id: follows._id })
  );
  return removed.length > 0;
}

export async function exists(followerId: string, targetType: FollowTargetType, targetId: string): Promise<boolean> {
  const total = await runQuery(getDb().$count(follows, isFollow(followerId, targetType, targetId)));
  return total > 0;
}

/**
 * Everything a person follows, or only the ones among the given targets.
 */
export async function findByFollower(followerId: string, targetIds?: string[]): Promise<IFollow[]> {
  return runQuery(
    getDb()
      .select()
      .from(follows)
      .where(and(eq(follows.followerId, followerId), targetIds && inArray(follows.targetId, targetIds)))
  );
}

const followRepository = {
  add,
  remove,
  exists,
  findByFollower,
};

export default followRepository;
