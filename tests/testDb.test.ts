import { afterEach, describe, expect, it } from "vitest";
import config from "../src/config/env.ts";
import { connectDB, getDb } from "../src/database/client.ts";
import { users } from "../src/database/schema/index.ts";
import { startTestDb, stopTestDb } from "./helpers/testDb.ts";

/**
 * Makes sure the test setup itself is safe: tests get an empty database of
 * their own and never see the real one.
 */

afterEach(stopTestDb);

describe("test database", () => {
  it("hides the real database settings from tests", async () => {
    expect(config.env).toBe("test");
    expect(config.database.tursoUrl).toBe("");
    expect(config.database.tursoAuthToken).toBe("");
    expect(config.database.mongoUri).toBe(
      process.env.MONGO_URI_TEST || "mongodb://localhost:27017/begin_test"
    );
    await expect(connectDB()).rejects.toThrow(/TURSO_DATABASE_URL is not defined/);
  });

  it("is the database the app itself uses", async () => {
    const db = await startTestDb();
    expect(getDb()).toBe(db);
  });

  it("starts empty every time", async () => {
    const first = await startTestDb();
    await first.insert(users).values({ email: "someone@example.com" });
    expect(await first.$count(users)).toBe(1);
    await stopTestDb();

    const second = await startTestDb();
    expect(await second.$count(users)).toBe(0);
  });

  it("handles parallel writes and batches", async () => {
    const db = await startTestDb();
    await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        db.batch([
          db.insert(users).values({ email: `first-${i}@example.com` }),
          db.insert(users).values({ email: `second-${i}@example.com` }),
        ])
      )
    );
    expect(await db.$count(users)).toBe(40);
  });

  it("saves all of a batch or none of it", async () => {
    const db = await startTestDb();
    const sameEmail = { email: "same@example.com" };
    await expect(
      db.batch([db.insert(users).values(sameEmail), db.insert(users).values(sameEmail)])
    ).rejects.toThrow();
    expect(await db.$count(users)).toBe(0);
  });
});
