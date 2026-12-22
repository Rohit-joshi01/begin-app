import { sql, type SQL } from "drizzle-orm";
import type { SQLiteColumn } from "drizzle-orm/sqlite-core";

/**
 * Small SQL expressions the repositories share, for searching text and for
 * working with the lists that are stored as JSON.
 */

// ── Searching (upper and lower case count as the same) ───────────────────────

/** The text appears anywhere in the column. */
export const contains = (column: SQLiteColumn | SQL, text: string): SQL =>
  sql`instr(lower(${column}), lower(${text})) > 0`;

/** The text appears in at least one item of the list. */
export const someItemContains = (list: SQLiteColumn, text: string): SQL =>
  sql`EXISTS (SELECT 1 FROM json_each(${list}) AS item WHERE instr(lower(item.value), lower(${text})) > 0)`;

/** The list has an item that is exactly this text. */
export const hasItem = (list: SQLiteColumn, text: string): SQL =>
  sql`EXISTS (SELECT 1 FROM json_each(${list}) AS item WHERE lower(item.value) = lower(${text}))`;

// ── Changing lists ───────────────────────────────────────────────────────────
// The database changes its own copy of the list. Reading the list, changing it
// here and writing it back would lose an item when two requests overlap.

/** The list with one more item at the end. */
export const withItem = (list: SQLiteColumn, item: object): SQL =>
  sql`json_insert(${list}, '$[#]', json(${JSON.stringify(item)}))`;

/** The list without the item that has this id. */
export const withoutItem = (list: SQLiteColumn, itemId: string): SQL =>
  sql`(SELECT json_group_array(json(item.value)) FROM json_each(${list}) AS item
    WHERE json_extract(item.value, '$._id') <> ${itemId})`;
