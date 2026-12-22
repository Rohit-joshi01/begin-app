import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { getDb } from "../src/database/client.ts";
import { profiles, users } from "../src/database/schema/index.ts";
import authRepository from "../src/modules/auth/auth.repository.ts";
import * as onboardingService from "../src/modules/onboarding/onboarding.service.ts";
import profileRepository from "../src/modules/profiles/profile.repository.ts";
import * as profileService from "../src/modules/profiles/profile.service.ts";
import { startTestDb, stopTestDb } from "./helpers/testDb.ts";

/**
 * Profiles and onboarding, including the columns the repository works out itself.
 */

let userId: string;

beforeAll(async () => {
  await startTestDb();
});

beforeEach(async () => {
  await getDb().delete(users);
  userId = (await authRepository.create({ email: "asha@college.edu" }))._id;
});

afterAll(stopTestDb);

const COMPLETE = {
  fullName: "Asha Rao",
  college: "IIT Delhi",
  year: "3rd Year",
  branch: "CSE",
  bio: "Builder",
  skills: [" React ", "react", "Go"],
  interests: ["AI"],
  lookingFor: ["Designer"],
  weeklyHoursAvailable: 10,
};

const storedKeys = async () => {
  const [row] = await getDb().select().from(profiles).where(eq(profiles.userId, userId));
  return { cityKey: row.cityKey, skillKeys: row.skillKeys };
};

describe("profile repository", () => {
  it("fills in the defaults and never returns the search keys", async () => {
    const profile = await profileRepository.create({ userId });
    expect(profile).toMatchObject({
      userId,
      role: null,
      companion: null,
      linkedStartups: [],
      avatarUrl: "/images/default.svg",
      privacy: { hideYear: false, hideBranch: false, allowIntroRequests: true },
    });
    for (const found of [profile, await profileRepository.findById(profile._id)]) {
      expect(found).not.toHaveProperty("cityKey");
      expect(found).not.toHaveProperty("skillKeys");
      expect(found).not.toHaveProperty("account");
    }
  });

  it("can include the account, but never its password", async () => {
    await authRepository.updateById(userId, { passwordHash: "secret-hash" });
    await profileRepository.create({ userId });
    const profile = await profileRepository.findByUserId(userId, true);
    expect(profile?.userId).toEqual({ _id: userId, email: "asha@college.edu", role: "USER" });
  });

  it("keeps the search keys up to date on every kind of write", async () => {
    await profileRepository.create({ userId, college: "IIT Delhi" });
    expect(await storedKeys()).toEqual({ cityKey: "new delhi", skillKeys: [] });

    await profileRepository.updateByUserId(userId, { city: "  Navi   Mumbai ", skills: [" React ", "react", "Go"] });
    expect(await storedKeys()).toEqual({ cityKey: "navi mumbai", skillKeys: ["react", "go"] });

    await profileRepository.upsertByUserId(userId, { city: "", skills: [], joinerDetails: { skills: ["Figma"] } });
    expect(await storedKeys()).toEqual({ cityKey: "new delhi", skillKeys: ["figma"] });
  });

  it("keeps the search keys right when two edits overlap", async () => {
    await profileRepository.create({ userId });
    const { $client } = getDb() as any;
    const execute = $client.execute.bind($client);

    // Hold back the first edit's search keys until a second edit is finished
    let isHeld = false;
    const slow = vi.spyOn($client, "execute").mockImplementation(async (query: any) => {
      if (!isHeld && /^update .*"city_key"/.test(query.sql)) {
        isHeld = true;
        await new Promise((resolve) => setTimeout(resolve, 5));
        await profileRepository.updateByUserId(userId, { skills: ["Go"] });
      }
      return execute(query);
    });
    await profileRepository.updateByUserId(userId, { city: "Pune" });
    slow.mockRestore();

    expect(isHeld).toBe(true);
    expect(await storedKeys()).toEqual({ cityKey: "pune", skillKeys: ["go"] });
  });

  it("returns null when there is no profile to change", async () => {
    expect(await profileRepository.updateByUserId(userId, { bio: "Hi" })).toBeNull();
    expect(await profileRepository.refresh(userId)).toBeNull();
    expect(await profileRepository.findById("nope")).toBeNull();
  });
});

describe("profile service", () => {
  it("creates a missing profile the first time it is opened", async () => {
    const profile = await profileService.getProfileByUserId(userId);
    expect(profile?.userId).toMatchObject({ email: "asha@college.edu" });
    expect(await getDb().$count(profiles)).toBe(1);
  });

  it("creates a missing profile only once when it is opened several times at once", async () => {
    const opened = await Promise.all(Array.from({ length: 5 }, () => profileService.getProfileByUserId(userId)));
    expect(new Set(opened.map((profile) => profile?._id)).size).toBe(1);
    expect(await getDb().$count(profiles)).toBe(1);
  });

  it("gives and takes away the builder badge", async () => {
    await profileRepository.create({ userId });
    const builder = await profileService.updateProfile(userId, COMPLETE);
    expect(builder).toMatchObject({ profileCompletionPercentage: 90, isBuilder: true });
    expect(builder.builderBadgeAwardedAt).toBeInstanceOf(Date);

    const again = await profileService.updateProfile(userId, { bio: "Still a builder" });
    expect(again.builderBadgeAwardedAt).toEqual(builder.builderBadgeAwardedAt);

    const lost = await profileService.updateProfile(userId, { skills: "", interests: "" });
    expect(lost).toMatchObject({ profileCompletionPercentage: 70, isBuilder: false });
  });

  it("changes only what is sent", async () => {
    await profileRepository.create({ userId });
    await profileService.updateProfile(userId, { ...COMPLETE, socialLinks: { github: "https://github.com/asha" } });
    const updated = await profileService.updateProfile(userId, { socialLinks: { twitter: " @asha " }, privacy: { hideYear: true } });
    expect(updated).toMatchObject({
      fullName: "Asha Rao",
      socialLinks: { linkedin: "", github: "https://github.com/asha", twitter: "@asha", portfolio: "" },
      privacy: { hideYear: true, hideBranch: false, allowIntroRequests: true },
    });
    await expect(profileService.updateProfile(userId, { availabilityStatus: "Asleep" })).rejects.toMatchObject({ statusCode: 400 });
    expect(await profileService.updateProfile(userId, {})).toMatchObject({ fullName: "Asha Rao" });
  });

  it("keeps every project when several are added at once", async () => {
    await profileRepository.create({ userId });
    await Promise.all(
      Array.from({ length: 5 }, (_, i) =>
        profileService.addPastWork(userId, { title: `It's "project" ${i}`, url: "https://example.com" })
      )
    );
    const { pastWork } = (await profileRepository.findByUserId(userId))!;
    expect(pastWork.map((work) => work.title).sort()).toEqual([0, 1, 2, 3, 4].map((i) => `It's "project" ${i}`));

    const left = await profileService.deletePastWork(userId, pastWork[1]._id);
    expect(left.pastWork.map((work) => work._id)).toEqual(pastWork.filter((_, i) => i !== 1).map((work) => work._id));
  });

  it("hides the year from others but not from its owner", async () => {
    await profileRepository.create({ userId, ...COMPLETE });
    await profileService.updatePrivacySettings(userId, { hideYear: true });
    expect(await profileService.getPublicProfileById(userId, userId)).toMatchObject({ year: "3rd Year", isOwner: true });
    const seenByOthers = await profileService.getPublicProfileById(userId, "507f1f77bcf86cd799439011");
    expect(seenByOthers).not.toHaveProperty("year");
    expect(seenByOthers).toMatchObject({ branch: "CSE", isOwner: false });
  });
});

describe("onboarding", () => {
  it("saves a role even when the profile is missing", async () => {
    await onboardingService.saveRole(userId, "FOUNDER");
    await onboardingService.saveRole(userId, "BOTH");
    expect(await onboardingService.getOnboardingState(userId)).toMatchObject({ role: "BOTH", isOnboarded: false });
    expect(await getDb().$count(profiles)).toBe(1);
  });

  it("keeps what was not sent again", async () => {
    await profileRepository.create({ userId, city: "Pune", founderDetails: { startupName: "CampusCart", stage: "Idea" } });
    const { profile } = await onboardingService.completeProfileSetup(userId, {
      fullName: "Asha Rao",
      college: "IIT Delhi",
      stage: "Building",
      skills: "React, Go,",
      interests: [" AI ", ""],
      pastWork: [{ title: "Portfolio", url: "https://example.com", linkType: "Portfolio", description: "" }],
    });
    expect(profile).toMatchObject({
      isOnboarded: true,
      city: "Pune",
      founderDetails: { startupName: "CampusCart", stage: "Building" },
      skills: ["React", "Go"],
      joinerDetails: { skills: ["React", "Go"] },
      interests: ["AI"],
    });
    expect(profile.pastWork[0]._id).toMatch(/^[0-9a-f]{24}$/);
  });
});
