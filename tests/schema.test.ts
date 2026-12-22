import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/libsql/migrator";
import { connectDB, disconnectDB, type Database } from "../src/database/client.ts";
import { blocks, follows, profiles, startupMembers, startups, users } from "../src/database/schema/index.ts";
import { generateId } from "../src/shared/utils/id.utils.ts";

/**
 * Checks the Turso tables by running the real migrations on an in-memory
 * database, so no real data is ever touched.
 */

let db: Database;
let emailCount = 0;

async function makeUser() {
  const [user] = await db.insert(users).values({ email: `user-${++emailCount}@example.com` }).returning();
  return user;
}

/** The database's own error code; Drizzle wraps the original error in `cause`. */
async function errorCode(query: PromiseLike<unknown>): Promise<string | undefined> {
  try {
    await query;
  } catch (error: any) {
    return error.cause?.extendedCode;
  }
  return undefined;
}

beforeAll(async () => {
  vi.spyOn(console, "log").mockImplementation(() => {});
  db = await connectDB(":memory:");
  await migrate(db, { migrationsFolder: "src/database/migrations" });
});

afterAll(async () => {
  await disconnectDB();
  vi.restoreAllMocks();
});

describe("ids", () => {
  it("look like the existing MongoDB ids and sort in creation order", () => {
    const ids = Array.from({ length: 1000 }, generateId);
    for (const id of ids) expect(id).toMatch(/^[0-9a-f]{24}$/);
    expect(new Set(ids).size).toBe(ids.length);
    expect([...ids].sort()).toEqual(ids);
  });
});

describe("defaults", () => {
  it("fills in a new account", async () => {
    const user = await makeUser();
    expect(user).toMatchObject({ role: "USER", isActive: true, isEmailVerified: false, googleId: null });
    expect(user._id).toMatch(/^[0-9a-f]{24}$/);
    expect(user.createdAt).toBeInstanceOf(Date);
  });

  it("fills in a new profile, including the nested details", async () => {
    const user = await makeUser();
    const [profile] = await db.insert(profiles).values({ userId: user._id }).returning();
    expect(profile).toMatchObject({
      fullName: "",
      role: null,
      skills: [],
      pastWork: [],
      availabilityStatus: "Just exploring",
      companion: null,
      isOnboarded: false,
      privacy: { hideYear: false, hideBranch: false, allowIntroRequests: true },
      founderDetails: { startupName: "", stage: "" },
      joinerDetails: { skills: [] },
    });
  });

  it("moves updatedAt forward on an update and leaves createdAt alone", async () => {
    const old = new Date("2026-01-01T00:00:00Z");
    const user = await makeUser();
    await db.update(users).set({ createdAt: old, updatedAt: old }).where(eq(users._id, user._id));

    const [updated] = await db.update(users).set({ isActive: false }).where(eq(users._id, user._id)).returning();
    expect(updated.createdAt).toEqual(old);
    expect(updated.updatedAt.getTime()).toBeGreaterThan(old.getTime());
  });
});

describe("lists stored as JSON", () => {
  it("come back exactly as they were saved", async () => {
    const owner = await makeUser();
    const openRoles = [
      {
        _id: generateId(),
        title: "Designer",
        skillsNeeded: ["Figma", "C++"],
        commitmentHours: 10,
        roleType: "co-founder" as const,
        status: "OPEN" as const,
        createdAt: new Date().toISOString(),
      },
    ];
    const [startup] = await db
      .insert(startups)
      .values({ ownerId: owner._id, name: "Test", pitch: "Test pitch", openRoles })
      .returning();
    expect(startup.openRoles).toEqual(openRoles);
    expect(startup.milestones).toEqual([]);
  });
});

describe("rules enforced by the database", () => {
  it("allows one account per email, but many without a Google id", async () => {
    const user = await makeUser();
    await makeUser();
    expect(await errorCode(db.insert(users).values({ email: user.email }))).toBe("SQLITE_CONSTRAINT_UNIQUE");
  });

  it("rejects a profile without an account", async () => {
    expect(await errorCode(db.insert(profiles).values({ userId: generateId() }))).toBe(
      "SQLITE_CONSTRAINT_FOREIGNKEY"
    );
  });

  it("never stores the same follow twice", async () => {
    const user = await makeUser();
    const follow = { followerId: user._id, targetType: "USER" as const, targetId: generateId() };
    await db.insert(follows).values(follow);
    expect(await errorCode(db.insert(follows).values(follow))).toBe("SQLITE_CONSTRAINT_UNIQUE");
  });

  it("deletes an account's own records with it", async () => {
    const [user, other] = [await makeUser(), await makeUser()];
    await db.insert(profiles).values({ userId: user._id });
    await db.insert(blocks).values({ blockerId: other._id, blockedId: user._id });

    await db.delete(users).where(eq(users._id, user._id));
    expect(await db.select().from(profiles).where(eq(profiles.userId, user._id))).toEqual([]);
    expect(await db.select().from(blocks).where(eq(blocks.blockedId, user._id))).toEqual([]);
  });

  it("keeps an account that still owns a startup", async () => {
    const owner = await makeUser();
    const [startup] = await db
      .insert(startups)
      .values({ ownerId: owner._id, name: "Kept", pitch: "Still has an owner" })
      .returning();
    await db.insert(startupMembers).values({ startupId: startup._id, userId: owner._id, role: "Founder" });

    expect(await errorCode(db.delete(users).where(eq(users._id, owner._id)))).toMatch(/^SQLITE_CONSTRAINT/);
    expect(await db.select().from(startups).where(eq(startups._id, startup._id))).toHaveLength(1);

    // Deleting the startup removes its team and frees the account
    await db.delete(startups).where(eq(startups._id, startup._id));
    expect(await db.select().from(startupMembers).where(eq(startupMembers.startupId, startup._id))).toEqual([]);
    expect(await errorCode(db.delete(users).where(eq(users._id, owner._id)))).toBeUndefined();
  });
});
