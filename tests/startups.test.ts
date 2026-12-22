import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import app from "../src/app.ts";
import { getDb } from "../src/database/client.ts";
import { startupMembers, startups, users } from "../src/database/schema/index.ts";
import authRepository from "../src/modules/auth/auth.repository.ts";
import { generateAuthToken } from "../src/modules/auth/auth.service.ts";
import profileRepository from "../src/modules/profiles/profile.repository.ts";
import * as startupService from "../src/modules/startups/startup.service.ts";
import { startTestDb, stopTestDb } from "./helpers/testDb.ts";

/**
 * Startups and their teams, which a profile's linked startups come from.
 */

const STRANGER = "507f1f77bcf86cd799439011";

let owner: string;
let teammate: string;

async function makeUser(name: string): Promise<string> {
  const account = await authRepository.create({ email: `${name}@college.edu` });
  await profileRepository.create({ userId: account._id, fullName: name, isOnboarded: true });
  return account._id;
}

const createStartup = (data = {}) =>
  startupService.createStartup(owner, { name: "CampusCart", pitch: "A campus marketplace", ...data });

const linkedStartups = async (userId: string) => (await profileRepository.findByUserId(userId))!.linkedStartups;

beforeAll(async () => {
  await startTestDb();
});

beforeEach(async () => {
  vi.restoreAllMocks();
  await getDb().delete(startups);
  await getDb().delete(users);
  owner = await makeUser("asha");
  teammate = await makeUser("dev");
});

afterAll(stopTestDb);

describe("creating and editing", () => {
  it("puts the owner on the team and on their profile", async () => {
    const startup = await createStartup({ industryTags: "E-Commerce, Campus" });
    expect(startup).toMatchObject({ ownerId: owner, stage: "Idea", visibility: "PUBLIC", industryTags: ["E-Commerce", "Campus"] });
    expect(startup.teamMembers).toMatchObject([{ userId: owner, role: "Founder" }]);
    expect(await linkedStartups(owner)).toMatchObject([{ startupId: startup._id, name: "CampusCart", stage: "Idea", role: "Founder" }]);
    expect((await profileRepository.findByUserId(owner))!.profileCompletionPercentage).toBe(20);
  });

  it("saves nothing when the owner has no account", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(startupService.createStartup(STRANGER, { name: "X", pitch: "Y" })).rejects.toMatchObject({ statusCode: 500 });
    expect(await getDb().$count(startups)).toBe(0);
  });

  it("shows a new name on every member's profile", async () => {
    const startup = await createStartup();
    await startupService.inviteTeamMember(startup._id, owner, { email: "dev@college.edu", role: "Designer" });
    await startupService.updateStartup(startup._id, owner, { name: "CampusKart", stage: "Launched" });
    expect(await linkedStartups(teammate)).toMatchObject([{ name: "CampusKart", stage: "Launched", role: "Designer" }]);
  });

  it("keeps a stealth startup hidden when only its name is edited", async () => {
    const startup = await createStartup({ visibility: "STEALTH", stage: "Launched", problem: "Secret problem" });
    const cookie = `token=${generateAuthToken({ _id: owner, email: "asha@college.edu" })}`;
    const res = await request(app as any).put(`/api/startup/${startup._id}`).set("Cookie", cookie).send({ name: "Renamed" });
    expect(res.status).toBe(200);
    expect(res.body.startup).toMatchObject({ name: "Renamed", visibility: "STEALTH", stage: "Launched", problem: "Secret problem" });
  });

  it("only lets the owner change it", async () => {
    const startup = await createStartup();
    await expect(startupService.updateStartup(startup._id, teammate, { name: "Mine" })).rejects.toMatchObject({ statusCode: 403 });
    await expect(startupService.archiveStartup(startup._id, teammate)).rejects.toMatchObject({ statusCode: 403 });
    await expect(startupService.updateStartup(STRANGER, owner, { name: "Mine" })).rejects.toMatchObject({ statusCode: 404 });
  });
});

describe("team", () => {
  it("adds people who have an account and invites the others", async () => {
    const startup = await createStartup();
    await startupService.inviteTeamMember(startup._id, owner, { email: " Dev@College.edu ", role: "Designer" });
    const updated = await startupService.inviteTeamMember(startup._id, owner, { email: "new@college.edu" });

    expect(updated.teamMembers.map((member) => [member.userId, member.role])).toEqual([[owner, "Founder"], [teammate, "Designer"]]);
    expect(updated.invitations).toMatchObject([
      { email: "dev@college.edu", status: "ACCEPTED" },
      { email: "new@college.edu", status: "PENDING", role: "Team Member" },
    ]);
    await expect(startupService.inviteTeamMember(startup._id, owner, { email: "dev@college.edu" })).rejects.toThrow(/already a member/);
    await expect(startupService.inviteTeamMember(startup._id, owner, { email: "new@college.edu" })).rejects.toThrow(/already pending/);
  });

  it("adds someone once when the same invite is sent twice at once", async () => {
    const startup = await createStartup();
    const invite = () => startupService.inviteTeamMember(startup._id, owner, { email: "dev@college.edu" });
    const results = await Promise.allSettled([invite(), invite()]);
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);

    const saved = await startupService.getStartupById(startup._id, owner);
    expect(saved.teamMembers).toHaveLength(2);
    expect(saved.invitations).toHaveLength(1);
  });

  it("removes a member from the team and from their profile", async () => {
    const startup = await createStartup();
    await startupService.inviteTeamMember(startup._id, owner, { email: "dev@college.edu" });
    const updated = await startupService.removeTeamMember(startup._id, owner, teammate);
    expect(updated.teamMembers).toHaveLength(1);
    expect(await linkedStartups(teammate)).toEqual([]);
    await expect(startupService.removeTeamMember(startup._id, owner, owner)).rejects.toMatchObject({ statusCode: 400 });
  });

  it("hands over the startup by email or id", async () => {
    const startup = await createStartup();
    const updated = await startupService.transferOwnership(startup._id, owner, "DEV@college.edu");
    expect(updated.ownerId).toBe(teammate);
    expect(updated.teamMembers.map((member) => member.userId)).toEqual([owner, teammate]);

    const back = await startupService.transferOwnership(startup._id, teammate, owner);
    expect(back.ownerId).toBe(owner);
    expect(await getDb().$count(startupMembers)).toBe(2);
    await expect(startupService.transferOwnership(startup._id, owner, "nobody@college.edu")).rejects.toMatchObject({ statusCode: 404 });
  });
});

describe("open roles and milestones", () => {
  it("keeps all of them when they are added at once, and removes the right one", async () => {
    const startup = await createStartup();
    await Promise.all([
      ...["Designer", "Developer", "Marketer"].map((title) => startupService.addOpenRole(startup._id, owner, { title, skillsNeeded: "Go, React", commitmentHours: "5" })),
      startupService.addMilestone(startup._id, owner, { title: "First user" }),
    ]);
    const saved = await startupService.getStartupById(startup._id, owner);
    expect(saved.milestones).toMatchObject([{ title: "First user", milestoneType: "Custom update" }]);
    expect(saved.openRoles).toHaveLength(3);
    expect(saved.openRoles[0]).toMatchObject({ skillsNeeded: ["Go", "React"], commitmentHours: 5, roleType: "teammate", status: "OPEN" });

    const left = await startupService.deleteOpenRole(startup._id, owner, saved.openRoles[1]._id);
    expect(left.openRoles.map((role) => role._id)).toEqual([saved.openRoles[0]._id, saved.openRoles[2]._id]);
  });
});

describe("who sees what", () => {
  const secret = { visibility: "STEALTH", problem: "Secret problem", links: { website: "https://a.example", demo: "https://demo.example" } };

  it("hides stealth details from everyone outside the team", async () => {
    const startup = await createStartup(secret);
    const outside = await startupService.getStartupById(startup._id, teammate);
    expect(outside).toMatchObject({ isStealthMasked: true, isMember: false, links: { website: "https://a.example" } });
    expect(JSON.stringify(outside)).not.toMatch(/Secret problem|demo\.example/);

    await startupService.inviteTeamMember(startup._id, owner, { email: "dev@college.edu" });
    expect(await startupService.getStartupById(startup._id, teammate)).toMatchObject({ problem: "Secret problem", isMember: true, isOwner: false });
  });

  it("lists by stage, industry and search, newest first, without archived ones", async () => {
    const first = await createStartup({ industryTags: ["FinTech"], stage: "Launched" });
    const second = await createStartup({ name: "100% Pulse_AI", industryTags: ["AI"] });
    const archived = await createStartup({ name: "Old" });
    await startupService.archiveStartup(archived._id, owner);

    const names = async (query: object) => (await startupService.listStartups(query, teammate)).map((startup) => startup._id);
    expect(await names({})).toEqual([second._id, first._id]);
    expect(await names({ stage: "Launched" })).toEqual([first._id]);
    expect(await names({ industry: "fintech" })).toEqual([first._id]);
    expect(await names({ industry: "fin" })).toEqual([]);
    expect(await names({ search: "pulse_" })).toEqual([second._id]);
    expect(await names({ search: "%" })).toEqual([second._id]);
    expect(await names({ search: "(.*" })).toEqual([]);
    expect(await startupService.getStartupById(archived._id, owner)).toBeNull();
  });
});
