import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sql } from "drizzle-orm";

/**
 * Turso connection tests. They only use in-memory databases and local
 * addresses, so no real database is ever touched.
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

  it("falls back to a local file in development only", async () => {
    for (const [env, url] of [["development", "file:local.db"], ["test", ""], ["production", ""]]) {
      await loadClient({ NODE_ENV: env });
      const { default: config } = await import("../src/config/env.ts");
      expect(config.database.tursoUrl, env).toBe(url);
    }
  });

  it("refuses to start in production without a URL", async () => {
    const { connectDB } = await loadClient({ NODE_ENV: "production" });
    await expect(connectDB()).rejects.toThrow(/TURSO_DATABASE_URL is not defined/);
  });

  it.each(["libsql", "https", "wss"])("refuses a remote %s:// database without a token", async (scheme) => {
    const { connectDB } = await loadClient({ TURSO_DATABASE_URL: `${scheme}://example.invalid` });
    await expect(connectDB()).rejects.toThrow(/TURSO_AUTH_TOKEN is required/);
  });

  it("sends no authorization header when there is no token", async () => {
    const sentHeaders: (string | undefined)[] = [];
    const server = createServer((req, res) => {
      sentHeaders.push(req.headers.authorization);
      res.writeHead(500).end();
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));

    try {
      const { connectDB } = await loadClient();
      const { port } = server.address() as AddressInfo;
      await expect(connectDB(`http://127.0.0.1:${port}`)).rejects.toThrow();
      expect(sentHeaders.length).toBeGreaterThan(0);
      expect(sentHeaders.every((header) => header === undefined)).toBe(true);
    } finally {
      server.closeAllConnections();
      server.close();
    }
  });

  it("fails when the database cannot be reached, and stays disconnected", async () => {
    const { connectDB, getDb } = await loadClient();
    await expect(connectDB("http://127.0.0.1:1")).rejects.toThrow();
    expect(() => getDb()).toThrow(/not connected/);
  });
});
