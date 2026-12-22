import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import type { Database } from "../src/database/client.ts";
import { copyRows, prepareRows, type MongoData } from "../src/database/copy-from-mongo.ts";
import { posts, profiles, startupMembers, startups, users } from "../src/database/schema/index.ts";
import authRepository from "../src/modules/auth/auth.turso.repository.ts";
import { startTestDb, stopTestDb } from "./helpers/testDb.ts";

/**
 * Copies made-up MongoDB documents into a test database.
 */

const newId = () => new mongoose.Types.ObjectId();
const created = new Date("2026-01-02T03:04:05.678Z");

let db: Database;

beforeEach(async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  db = await startTestDb();
});

afterEach(async () => {
  vi.restoreAllMocks();
  await stopTestDb();
});

/** A founder and a teammate with one startup. */
function sampleData() {
  const founder = { _id: newId(), email: "Asha@College.edu", passwordHash: bcrypt.hashSync("password123", 4), createdAt: created, updatedAt: created, __v: 0 };
  const teammate = { _id: newId(), email: "dev@college.edu", googleId: "google-1", isActive: false };
  const startup = {
    _id: newId(),
    ownerId: founder._id,
    name: "CampusCart",
    pitch: "A campus marketplace",
    links: { github: "https://github.com/example" },
    teamMembers: [
      { _id: newId(), userId: founder._id, role: "Founder", joinedDate: created },
      { _id: newId(), userId: teammate._id, role: "Designer", joinedDate: created },
    ],
    openRoles: [{ _id: newId(), title: "Growth", skillsNeeded: ["Marketing"], status: "OPEN", createdAt: created }],
    createdAt: created,
  };
  const profile: any = {
    _id: newId(),
    userId: founder._id,
    fullName: "Asha Rao",
    college: "IIT Delhi",
    skills: [" React ", "react", "Node.js"],
    pastWork: [{ title: "Portfolio", url: "https://example.com" }],
    privacy: { hideYear: true },
    linkedStartups: [{ startupId: startup._id, name: "CampusCart", role: "Founder" }],
  };
  const data: MongoData = {
    auths: [founder, teammate],
    profiles: [profile],
    startups: [startup],
    follows: [{ _id: newId(), followerId: teammate._id, targetType: "USER", targetId: profile._id }],
    shortlists: [{ _id: newId(), userId: founder._id, itemType: "STARTUP", itemId: startup._id, note: "ours" }],
    blocks: [{ _id: newId(), blockerId: founder._id, blockedId: teammate._id }],
    posts: [{ _id: newId(), title: "Hello", postType: "Update", body: "First", profileImageUrl: "/a.svg", StartupName: "CampusCart", time: created, likesCount: 4 }],
  };
  return { data, founder, teammate, startup, profile };
}

describe("copying MongoDB to Turso", () => {
  it("keeps ids, dates and passwords", async () => {
    const { data, founder } = sampleData();
    const { rows, notes } = prepareRows(data);
    expect(notes).toEqual([]);
    await copyRows(db, rows);

    const user = await authRepository.findByEmailWithPassword("asha@college.edu");
    expect(user).toMatchObject({ _id: String(founder._id), createdAt: created, updatedAt: created, isActive: true });
    expect(await bcrypt.compare("password123", user!.passwordHash!)).toBe(true);
    expect(await authRepository.findByGoogleIdOrEmail("google-1", "")).toMatchObject({ isActive: false });
  });

  it("fills in missing profile details and the People search keys", async () => {
    const { data, profile } = sampleData();
    await copyRows(db, prepareRows(data).rows);

    const [copied] = await db.select().from(profiles);
    expect(copied).toMatchObject({
      _id: String(profile._id),
      skills: [" React ", "react", "Node.js"],
      skillKeys: ["react", "node.js"],
      cityKey: "new delhi", // from the college, because the city is empty
      privacy: { hideYear: true, hideBranch: false, allowIntroRequests: true },
      companion: null,
    });
    expect(copied.pastWork[0]._id).toMatch(/^[0-9a-f]{24}$/);
    expect(copied.createdAt).toEqual(profile._id.getTimestamp());
  });

  it("moves the team into its own table and keeps nested ids", async () => {
    const { data, startup } = sampleData();
    await copyRows(db, prepareRows(data).rows);

    const [copied] = await db.select().from(startups);
    expect(copied.links).toEqual({ website: "", demo: "", github: "https://github.com/example", pitchDeck: "" });
    expect(copied.openRoles[0]).toMatchObject({ _id: String(startup.openRoles[0]._id), createdAt: created.toISOString() });

    const team = await db.select().from(startupMembers);
    expect(team.map((member) => member.role).sort()).toEqual(["Designer", "Founder"]);
    expect(team[0].joinedDate).toEqual(created);
    expect((await db.select().from(posts))[0]).toMatchObject({ StartupName: "CampusCart", likesCount: 4, time: created });
  });

  it("explains everything it leaves out", () => {
    const { data, startup, profile, founder } = sampleData();
    const nobody = newId();
    data.auths[0].oldField = true;
    data.profiles.push({ _id: newId(), userId: nobody });
    data.follows.push({ _id: newId(), followerId: nobody, targetType: "USER", targetId: profile._id });
    data.blocks.push({ _id: newId(), blockerId: founder._id, blockedId: nobody });
    startup.teamMembers.push(startup.teamMembers[0]);
    profile.linkedStartups.push({ name: "Old idea", startupId: null });

    const { rows, notes } = prepareRows(data);
    expect(rows.profiles).toHaveLength(1);
    expect(rows.follows).toHaveLength(1);
    expect(rows.blocks).toHaveLength(1);
    expect(rows.startupMembers).toHaveLength(2);
    for (const text of ["oldField", "userId has no account", "followerId has no account", "blockedId has no account", "twice", "Old idea"]) {
      expect(notes.join("\n")).toContain(text);
    }
    expect(notes).toHaveLength(6);
  });

  it("copies nothing at all when one record is refused", async () => {
    const { data } = sampleData();
    data.auths[1].email = "ASHA@college.edu";
    await expect(copyRows(db, prepareRows(data).rows)).rejects.toThrow(/share a value that must be unique/);
    expect(await db.$count(users)).toBe(0);
  });

  it("refuses to run twice", async () => {
    const { rows } = prepareRows(sampleData().data);
    await copyRows(db, rows);
    await expect(copyRows(db, rows)).rejects.toThrow(/Turso already has 2 rows in users/);
    expect(await db.$count(users)).toBe(2);
  });

  it("handles more rows than fit in one statement", async () => {
    const auths = Array.from({ length: 1050 }, (_, i) => ({ _id: newId(), email: `user-${i}@college.edu` }));
    const { rows } = prepareRows({ auths, profiles: auths.map((user) => ({ _id: newId(), userId: user._id })) });
    await copyRows(db, rows);
    expect(await db.$count(profiles)).toBe(1050);
  });
});
