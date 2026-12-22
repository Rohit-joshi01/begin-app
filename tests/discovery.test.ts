import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getDb } from "../src/database/client.ts";
import { follows, shortlists } from "../src/database/schema/index.ts";
import authRepository from "../src/modules/auth/auth.repository.ts";
import * as discoveryService from "../src/modules/discovery/discovery.service.ts";
import * as postService from "../src/modules/posts/post.service.ts";
import profileRepository, { type ProfileChanges } from "../src/modules/profiles/profile.repository.ts";
import * as startupService from "../src/modules/startups/startup.service.ts";
import { startTestDb, stopTestDb } from "./helpers/testDb.ts";

/**
 * Searching, suggested matches, follows, shortlists and the post feed.
 */

async function makePerson(name: string, profile: ProfileChanges) {
  const account = await authRepository.create({ email: `${name.toLowerCase()}@college.edu` });
  const saved = await profileRepository.create({ userId: account._id, fullName: name, isOnboarded: true, ...profile });
  return { userId: account._id, id: saved._id };
}

let asha: Awaited<ReturnType<typeof makePerson>>;
let kabir: Awaited<ReturnType<typeof makePerson>>;
let sana: Awaited<ReturnType<typeof makePerson>>;
let cart: string;
let pulse: string;

const ids = (items: { _id: string }[]) => items.map((item) => item._id);

beforeAll(async () => {
  await startTestDb();
  asha = await makePerson("Asha", { skills: ["React"], interests: ["FinTech"], lookingFor: ["Figma"] });
  kabir = await makePerson("Kabir", {
    skills: ["Figma", "UI/UX Design"],
    interests: ["fintech"],
    year: "3rd Year",
    branch: "Computer Science",
    availabilityStatus: "Open to join",
    lookingFor: ["Early Stage"],
    privacy: { hideYear: true, hideBranch: true, allowIntroRequests: false },
  });
  sana = await makePerson("Sana", { bio: "100% builder", skills: ["Rust"] });
  await makePerson("Unfinished", { isOnboarded: false, skills: ["Figma"] });

  cart = (await startupService.createStartup(asha.userId, { name: "CampusCart", pitch: "Marketplace", industryTags: ["E-Commerce"] }))._id;
  pulse = (
    await startupService.createStartup(kabir.userId, {
      name: "PulseAI", pitch: "Logging", problem: "Hidden", visibility: "STEALTH", stage: "Launched", industryTags: ["FinTech"],
    })
  )._id;
  await startupService.addOpenRole(pulse, kabir.userId, { title: "Frontend Engineer", skillsNeeded: ["React Native"] });
});

afterAll(stopTestDb);

describe("member search", () => {
  it.each([
    ["kab", {}, "name"],
    ["ux design", {}, "skill"],
    ["early", {}, "looking for"],
    ["", { skill: "figma" }, "exact skill filter"],
    ["", { branch: "computer" }, "branch filter"],
    ["", { year: "3rd Year" }, "year filter"],
    ["", { availability: "Open to join" }, "availability filter"],
    ["", { lookingFor: "early stage" }, "looking-for filter"],
  ])("finds Kabir with %j %j (%s)", async (query, filters, _matchedBy) => {
    expect(ids(await discoveryService.searchMembers(query, filters, asha.userId))).toEqual([kabir.id]);
  });

  it("treats special characters as plain text", async () => {
    expect(ids(await discoveryService.searchMembers("100%"))).toEqual([sana.id]);
    expect(await discoveryService.searchMembers("(.*")).toEqual([]);
    expect(await discoveryService.searchMembers("", { skill: "Fig" })).toEqual([]);
  });

  it("respects privacy, except for the person themselves", async () => {
    const [seenByOthers] = await discoveryService.searchMembers("kabir", {}, asha.userId);
    expect(seenByOthers).not.toHaveProperty("year");
    expect(seenByOthers).not.toHaveProperty("branch");
    expect(seenByOthers).toMatchObject({ canSendIntro: false, isOwner: false });
    const [own] = await discoveryService.searchMembers("kabir", {}, kabir.userId);
    expect(own).toMatchObject({ year: "3rd Year", isOwner: true });
  });
});

describe("startup search", () => {
  it.each([
    ["frontend", {}, "role title"],
    ["react", {}, "skill needed"],
    ["", { stage: "Launched" }, "stage"],
    ["", { industry: "fintech" }, "industry"],
    ["", { hasOpenRoles: "true" }, "open roles"],
  ])("finds PulseAI with %j %j (%s)", async (query, filters, _matchedBy) => {
    const found = await discoveryService.searchStartups(query, filters, asha.userId);
    expect(ids(found)).toEqual([pulse]);
    expect(found[0]).not.toHaveProperty("problem");
    expect(found[0]).not.toHaveProperty("links");
  });

  it("searches people and startups together", async () => {
    const results = await discoveryService.globalSearch("e");
    expect(ids(results.startups)).toEqual([pulse, cart]);
    expect(await discoveryService.globalSearch("  ")).toEqual({ members: [], startups: [] });
  });
});

describe("suggested matches", () => {
  it("suggests the best fit first and never yourself or your own startup", async () => {
    const { recommendedMembers, recommendedStartups } = await discoveryService.getSuggestedMatches(asha.userId);
    expect(ids(recommendedMembers)).toEqual([kabir.id, sana.id]);
    expect(recommendedMembers[0].matchReason).toBe("Complementary skill: UI/UX Design");
    expect(ids(recommendedStartups)).toEqual([pulse]);
    expect(recommendedStartups[0].matchReason).toBe("Open role matches your skill: Frontend Engineer");
    expect(recommendedStartups[0]).not.toHaveProperty("problem");
  });

  it("does not suggest a startup you already work on", async () => {
    await startupService.inviteTeamMember(pulse, kabir.userId, { email: "sana@college.edu" });
    expect(ids((await discoveryService.getSuggestedMatches(sana.userId)).recommendedStartups)).toEqual([cart]);
  });
});

describe("follows, shortlists and posts", () => {
  it("follows and unfollows", async () => {
    expect(await discoveryService.toggleFollow(asha.userId, "USER", kabir.id)).toEqual({ isFollowing: true });
    await discoveryService.toggleFollow(asha.userId, "STARTUP", pulse);
    expect(await discoveryService.getFollowingIds(asha.userId)).toEqual({ memberIds: [kabir.id], startupIds: [pulse] });
    expect(await discoveryService.isFollowing(asha.userId, "USER", kabir.id)).toBe(true);
    expect(await discoveryService.toggleFollow(asha.userId, "USER", kabir.id)).toEqual({ isFollowing: false });
    expect(await getDb().$count(follows)).toBe(1);
  });

  it("keeps a private shortlist with notes", async () => {
    await discoveryService.toggleShortlist(asha.userId, "USER", kabir.id, "n".repeat(400));
    await discoveryService.toggleShortlist(asha.userId, "STARTUP", pulse, "Ask about the role");
    const { members, startups } = await discoveryService.getShortlist(asha.userId);
    expect(members).toMatchObject([{ _id: kabir.id, shortlistNote: "n".repeat(300) }]);
    expect(members[0]).not.toHaveProperty("year");
    expect(startups).toMatchObject([{ _id: pulse, shortlistNote: "Ask about the role" }]);
    expect(startups[0]).not.toHaveProperty("problem");
    expect(await discoveryService.getShortlist(kabir.userId)).toEqual({ members: [], startups: [] });

    await discoveryService.toggleShortlist(asha.userId, "STARTUP", pulse);
    expect(await getDb().$count(shortlists)).toBe(1);
  });

  it("returns the newest posts first", async () => {
    const post = { body: "Hello", profileImageUrl: "/a.svg", StartupName: "CampusCart" };
    for (const title of ["First", "Second", "Third"]) await postService.createPost({ ...post, title });
    const recent = await postService.getRecentPosts(2);
    expect(recent.map((item) => item.title)).toEqual(["Third", "Second"]);
    expect(recent[0]).toMatchObject({ postType: "Update", likesCount: 0 });
  });
});
