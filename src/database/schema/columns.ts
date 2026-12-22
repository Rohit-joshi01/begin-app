import { integer, text } from "drizzle-orm/sqlite-core";
import { generateId } from "../../shared/utils/id.utils.ts";

/**
 * Columns and types shared by every table.
 */

/** Kept as `_id` in code because the services, views and API already use that name. */
export const primaryId = {
  _id: text("id").primaryKey().$defaultFn(generateId),
};

export const timestamps = {
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date())
    .$onUpdateFn(() => new Date()),
};

/**
 * One item of a list stored as JSON. The database can't add ids here, so `_id`
 * is required, and dates are strings because JSON has no date type.
 */
export type JsonItem<T> = {
  [K in keyof Omit<T, "_id">]: T[K] extends Date | undefined ? string : T[K];
} & { _id: string };
