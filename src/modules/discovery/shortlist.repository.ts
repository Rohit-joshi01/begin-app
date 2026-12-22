import { and, desc, eq, inArray } from "drizzle-orm";
import { getDb } from "../../database/client.ts";
import { runQuery } from "../../database/run-query.ts";
import { shortlists } from "../../database/schema/index.ts";
import type { IShortlist, ShortlistItemType } from "../../shared/types/database.types.ts";

/**
 * Repository for private bookmarks of members (USER) and startups (STARTUP).
 */

/**
 * Save an item. Doing it twice still leaves one bookmark.
 */
export async function add(userId: string, itemType: ShortlistItemType, itemId: string, note = ""): Promise<void> {
  await runQuery(getDb().insert(shortlists).values({ userId, itemType, itemId, note }).onConflictDoNothing());
}

/**
 * Remove a saved item. Returns false if it wasn't saved.
 */
export async function remove(userId: string, itemType: ShortlistItemType, itemId: string): Promise<boolean> {
  const removed = await runQuery(
    getDb()
      .delete(shortlists)
      .where(and(eq(shortlists.userId, userId), eq(shortlists.itemType, itemType), eq(shortlists.itemId, itemId)))
      .returning({ _id: shortlists._id })
  );
  return removed.length > 0;
}

/**
 * Everything a person saved, newest first, or only the ones among the given items.
 */
export async function findByUser(userId: string, itemIds?: string[]): Promise<IShortlist[]> {
  return runQuery(
    getDb()
      .select()
      .from(shortlists)
      .where(and(eq(shortlists.userId, userId), itemIds && inArray(shortlists.itemId, itemIds)))
      .orderBy(desc(shortlists.createdAt), desc(shortlists._id))
  );
}

const shortlistRepository = {
  add,
  remove,
  findByUser,
};

export default shortlistRepository;
