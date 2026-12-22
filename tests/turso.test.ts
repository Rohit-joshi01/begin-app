import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sql } from "drizzle-orm";

/**
 * Turso connection tests. They only use in-memory databases and an address
 * that refuses connections, so no real database is ever touched.
 */

/** Loads a fresh copy of the client with the given environment. */
async function loadClient(env: Record<string, string> = {}) {
  vi.resetModules();
  for (const [key, value] of Object.entries({ TURSO_DATABASE_URL: "", TURSO_AUTH_TOKEN: "", ...env })) {
    vi.stubEnv(key, value);
  }
  return import("../src/database/client.ts");
}

beforeEach(() => {
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("Turso connection", () => {
  it("connects, runs a query and disconnects", async () => {
    const { connectDB, disconnectDB, getDb } = await loadClient();
    await connectDB(":memory:");
    expect(await getDb().get(sql`SELECT 1 AS ok`)).toEqual({ ok: 1 });

    await disconnectDB();
    expect(() => getDb()).toThrow(/not connected/);
    await expect(disconnectDB()).resolves.toBeUndefined();
  });

  it("enforces foreign keys", async () => {
    const { connectDB, disconnectDB } = await loadClient();
    const db = await connectDB(":memory:");
    expect(await db.get(sql`PRAGMA foreign_keys`)).toEqual({ foreign_keys: 1 });
    await disconnectDB();
  });

  it("replaces the old connection when connecting again", async () => {
    const { connectDB, disconnectDB, getDb } = await loadClient();
    const first = await connectDB(":memory:");
    const second = await connectDB(":memory:");
    expect(getDb()).toBe(second);
    expect(getDb()).not.toBe(first);
    await disconnectDB();
  });

  it("refuses to start in production without a URL", async () => {
    const { connectDB } = await loadClient({ NODE_ENV: "production" });
    await expect(connectDB()).rejects.toThrow(/TURSO_DATABASE_URL is not defined/);
  });

  it("refuses a remote database without a token", async () => {
    const { connectDB } = await loadClient({ TURSO_DATABASE_URL: "libsql://example.turso.io" });
    await expect(connectDB()).rejects.toThrow(/TURSO_AUTH_TOKEN is required/);
  });

  it("fails when the database cannot be reached, and stays disconnected", async () => {
    const { connectDB, getDb } = await loadClient();
    await expect(connectDB("http://127.0.0.1:1")).rejects.toThrow();
    expect(() => getDb()).toThrow(/not connected/);
  });
});
