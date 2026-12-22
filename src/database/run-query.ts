import {
  DatabaseConstraintError,
  DatabaseError,
  DuplicateRecordError,
} from "../shared/database/database-errors.ts";

/**
 * Runs a query and turns driver errors into our own typed errors.
 *
 * Drizzle puts the SQL and its values in the error message, and controllers
 * send messages to the browser, so a raw error must never leave a repository.
 */
export async function runQuery<T>(query: PromiseLike<T>, duplicateMessage?: string): Promise<T> {
  try {
    return await query;
  } catch (error: any) {
    // Drizzle wraps the driver error in `cause`, except for batches
    const reason: string = (error.cause ?? error).message ?? "";

    // Matched by text because a remote Turso database sends no detailed error code
    if (reason.includes("UNIQUE constraint failed")) {
      throw new DuplicateRecordError(duplicateMessage);
    }

    console.error(`Turso Query Error: ${reason}`);
    if (reason.includes("constraint failed")) {
      throw new DatabaseConstraintError();
    }
    throw new DatabaseError("Something went wrong. Please try again.");
  }
}

export default runQuery;
