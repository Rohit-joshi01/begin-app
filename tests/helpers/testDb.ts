import { migrate } from "drizzle-orm/libsql/migrator";
import { connectDB, disconnectDB, type Database } from "../../src/database/client.ts";

/**
 * A private Turso database for one test file. It lives in memory, starts empty
 * with every migration applied, and disappears when the tests finish.
 *
 * The app shares this connection, so getDb() returns the same database.
 * Use db.batch() instead of db.transaction(): an in-memory database has only
 * one connection, and an open transaction blocks every other query on it.
 */

export async function startTestDb(): Promise<Database> {
  const db = await connectDB(":memory:");
  await migrate(db, { migrationsFolder: "src/database/migrations" });
  return db;
}

export async function stopTestDb(): Promise<void> {
  await disconnectDB();
}
