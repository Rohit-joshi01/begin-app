import { integer, text } from "drizzle-orm/sqlite-core";
import { generateId } from "../../shared/utils/id.utils.ts";

/**
 * Columns shared by every table.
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
