import { createClient, type Client } from "@libsql/client";
import { sql } from "drizzle-orm";
import { drizzle, type LibSQLDatabase } from "drizzle-orm/libsql";
import config from "../config/env.ts";
import * as schema from "./schema/index.ts";

/**
 * Turso (libSQL) connection shared by the whole app.
 * The server connects once on startup; repositories then call getDb().
 */

export type Database = LibSQLDatabase<typeof schema>;

let client: Client | null = null;
let db: Database | null = null;

export const connectDB = async (customUrl: string | null = null): Promise<Database> => {
  try {
    const url = customUrl || config.database.tursoUrl;
    const authToken = config.database.tursoAuthToken;

    if (!url) {
      throw new Error("TURSO_DATABASE_URL is not defined in environment variables");
    }
    if (/^(libsql|https|wss):/.test(url) && !authToken) {
      throw new Error("TURSO_AUTH_TOKEN is required for a remote Turso database");
    }

    // Connecting again replaces the old connection instead of leaking it
    client?.close();
    client = createClient({ url, authToken: authToken || undefined });
    db = drizzle(client, { schema });

    // createClient does not contact the database, so check that it really answers
    await client.execute("SELECT 1");

    console.log(`Turso Connected: ${url.split("?")[0]}`);
    return db;
  } catch (error: any) {
    client?.close();
    client = null;
    db = null;
    console.error(`Turso Connection Error: ${error.message}`);
    throw error;
  }
};

export const disconnectDB = async (): Promise<void> => {
  if (!client) return;

  client.close();
  client = null;
  db = null;
  console.log("Turso connection closed cleanly.");
};

export const getDb = (): Database => {
  if (!db) {
    throw new Error("Database is not connected. Call connectDB() first.");
  }
  return db;
};

/**
 * Stops with a clear message when the migrations were never run. Without this
 * check, the server would start and then fail on every request.
 */
export const requireTables = async (): Promise<void> => {
  const tables = await getDb().all(sql`SELECT name FROM sqlite_master WHERE name = 'users'`);
  if (tables.length === 0) {
    throw new Error("The Turso tables don't exist yet. Run `npm run db:migrate` first.");
  }
};

export default connectDB;
