import discoveryRepository, { type MemberFilters, type StartupFilters } from "./discovery.repository.ts";
import followRepository from "./follow.repository.ts";
import shortlistRepository from "./shortlist.repository.ts";
import profileRepository from "../profiles/profile.repository.ts";
import { BadRequestError } from "../../shared/errors/index.ts";
import type { FollowTargetType, ShortlistItemType } from "../../shared/types/database.types.ts";

/**
 * Service managing member and startup discovery, keyword search across
 * names and skills, multi-criteria filtering, suggested matches,
 * social follow tracking, and private shortlisting.
 */

// Member Directory with Multi-Criteria Filters
export async function searchMembers(
  query = "",
  filters: MemberFilters = {},
  requesterUserId: string | null = null
): Promise<any[]> {
  const members = await discoveryRepository.searchMembers(query, filters);

  // Enforce privacy controls for non-owners
  return members.map((member: any) => {
    const isOwner = member.userId._id === requesterUserId;
    const obj = { ...member };

    if (!isOwner) {
      if (obj.privacy?.hideYear) delete obj.year;
      if (obj.privacy?.hideBranch) delete obj.branch;
    }

    obj.canSendIntro = Boolean(obj.privacy?.allowIntroRequests !== false);
    obj.isOwner = isOwner;
    return obj;
  });
}

// Startup Directory with Multi-Criteria Filters
export async function searchStartups(
  query = "",
  filters: StartupFilters = {},
  requesterUserId: string | null = null
): Promise<any[]> {
  const startups = await discoveryRepository.searchStartups(query, filters);

  // Enforce stealth visibility
  return startups.map((startup: any) => {
    const isOwner = startup.ownerId._id === requesterUserId;
    const isMember = isOwner || startup.teamMembers.some((m: any) => m.userId === requesterUserId);

    const obj = { ...startup, isOwner, isMember };

    if (obj.visibility === "STEALTH" && !isMember) {
      delete obj.problem;
      delete obj.solution;
      delete obj.links;
    }

    return obj;
  });
}

// Unified Keyword Search
export async function globalSearch(keyword: string, requesterUserId: string | null = null): Promise<any> {
  const trimmed = (keyword || "").trim();
  if (!trimmed) {
    return { members: [], startups: [] };
  }

  const [members, startups] = await Promise.all([
    searchMembers(trimmed, {}, requesterUserId),
    searchStartups(trimmed, {}, requesterUserId),
  ]);

  return { members, startups };
}

// Suggested Matches (Rule-based complementary skills and shared interests)
export async function getSuggestedMatches(userId: string): Promise<any> {
  if (!userId) {
    return { recommendedMembers: [], recommendedStartups: [] };
  }

  const userProfile = await profileRepository.findByUserId(userId);
  if (!userProfile) {
    return { recommendedMembers: [], recommendedStartups: [] };
  }

  const userSkills = (userProfile.skills || []).map((s: string) => s.toLowerCase());
  const userInterests = (userProfile.interests || []).map((i: string) => i.toLowerCase());
  const userLookingFor = (userProfile.lookingFor || []).map((l: string) => l.toLowerCase());

  const COMPLEMENTARY_MAP = {
    technical: ["ui/ux design", "product management", "marketing", "growth", "business development", "finance"],
    design: ["frontend development", "react", "full stack", "node.js", "python", "mobile development"],
    business: ["full stack development", "react", "node.js", "python", "ui/ux design", "machine learning"],
  };

  const isTechnical = userSkills.some((s: string) =>
    ["react", "node.js", "python", "javascript", "backend", "full stack", "frontend"].some((tech) => s.includes(tech))
  );
  const isDesigner = userSkills.some((s: string) => ["design", "ui", "ux", "figma"].some((d) => s.includes(d)));

  let targetSkills: string[] = [];
  if (isTechnical) {
    targetSkills = [...COMPLEMENTARY_MAP.technical];
  } else if (isDesigner) {
    targetSkills = [...COMPLEMENTARY_MAP.design];
  } else {
    targetSkills = [...COMPLEMENTARY_MAP.business];
  }

  // 1. Recommended Members: query all other onboarded members
  const candidateMembers = await discoveryRepository.findOtherMembers(userId);

  const scoredMembers = candidateMembers.map((candidate: any) => {
    let score = 0;
    const reasons: string[] = [];

    const candSkills = (candidate.skills || []).map((s: string) => s.toLowerCase());
    const candInterests = (candidate.interests || []).map((i: string) => i.toLowerCase());

    const matchingCompSkills = candSkills.filter((s: string) =>
      targetSkills.some((target) => s.includes(target) || target.includes(s))
    );
    if (matchingCompSkills.length > 0) {
      score += matchingCompSkills.length * 3;
      reasons.push(`Complementary skill: ${candidate.skills.find((s: string) => matchingCompSkills.includes(s.toLowerCase()))}`);
    }

    if (userLookingFor.length > 0) {
      const lookingMatches = candSkills.filter((s: string) =>
        userLookingFor.some((looking) => s.includes(looking) || looking.includes(s))
      );
      if (lookingMatches.length > 0) {
        score += lookingMatches.length * 4;
        reasons.push(`Matches what you are looking for: ${lookingMatches.join(", ")}`);
      }
    }

    const sharedInterests = candInterests.filter((i: string) => userInterests.includes(i));
    if (sharedInterests.length > 0) {
      score += sharedInterests.length * 2;
      reasons.push(`Shared interest: ${sharedInterests[0]}`);
    }

    if (candidate.isBuilder) score += 2;
    if (candidate.availabilityStatus === "Open to join" || candidate.availabilityStatus === "Looking for co-founder") {
      score += 2;
    }

    const obj = { ...candidate };
    if (obj.privacy?.hideYear) delete obj.year;
    if (obj.privacy?.hideBranch) delete obj.branch;

    obj.score = score;
    obj.matchReason = reasons[0] || "Active builder on campus";
    return obj;
  });

  scoredMembers.sort((a: any, b: any) => b.score - a.score || b.profileCompletionPercentage - a.profileCompletionPercentage);
  const recommendedMembers = scoredMembers.slice(0, 5);

  // 2. Recommended Startups: match startups with open roles fitting user's skills
  const candidateStartups = await discoveryRepository.findOtherStartups(userId);

  const scoredStartups = candidateStartups.map((startup: any) => {
    let score = 0;
    const reasons: string[] = [];

    const openRoles = (startup.openRoles || []).filter((r: any) => r.status === "OPEN");
    for (const role of openRoles) {
      const neededSkills = (role.skillsNeeded || []).map((s: string) => s.toLowerCase());
      const hasSkill = neededSkills.some((needed: string) =>
        userSkills.some((userSkill: string) => needed.includes(userSkill) || userSkill.includes(needed))
      );
      if (hasSkill) {
        score += 5;
        reasons.push(`Open role matches your skill: ${role.title}`);
        break;
      }
    }

    const industryTags = (startup.industryTags || []).map((t: string) => t.toLowerCase());
    const sharedIndustry = industryTags.filter((t: string) => userInterests.includes(t));
    if (sharedIndustry.length > 0) {
      score += 3;
      reasons.push(`Industry matches your interest: ${sharedIndustry[0]}`);
    }

    if (openRoles.length > 0) score += 2;

    const obj = { ...startup };
    if (obj.visibility === "STEALTH") {
      delete obj.problem;
      delete obj.solution;
      delete obj.links;
    }

    obj.score = score;
    obj.matchReason = reasons[0] || (openRoles.length > 0 ? "Actively recruiting team members" : "Active campus venture");
    return obj;
  });

  scoredStartups.sort((a: any, b: any) => b.score - a.score || b.createdAt - a.createdAt);
  const recommendedStartups = scoredStartups.slice(0, 5);

  return { recommendedMembers, recommendedStartups };
}

// Follow a Member or Startup
export async function toggleFollow(
  followerUserId: string,
  targetType: FollowTargetType,
  targetId: string
): Promise<{ isFollowing: boolean }> {
  if (!followerUserId || !targetType || !targetId) {
    throw new BadRequestError("followerUserId, targetType, and targetId are required.");
  }

  if (await followRepository.remove(followerUserId, targetType, targetId)) {
    return { isFollowing: false };
  }

  await followRepository.add(followerUserId, targetType, targetId);
  return { isFollowing: true };
}

export async function isFollowing(
  followerUserId: string,
  targetType: FollowTargetType,
  targetId: string
): Promise<boolean> {
  if (!followerUserId) return false;
  return followRepository.exists(followerUserId, targetType, targetId);
}

export async function getFollowingIds(followerUserId: string): Promise<{ memberIds: string[]; startupIds: string[] }> {
  if (!followerUserId) return { memberIds: [], startupIds: [] };
  const follows = await followRepository.findByFollower(followerUserId);
  const memberIds = follows.filter((f) => f.targetType === "USER").map((f) => f.targetId);
  const startupIds = follows.filter((f) => f.targetType === "STARTUP").map((f) => f.targetId);
  return { memberIds, startupIds };
}

// Private Shortlist
export async function toggleShortlist(
  userId: string,
  itemType: ShortlistItemType,
  itemId: string,
  note = ""
): Promise<{ isShortlisted: boolean }> {
  if (!userId || !itemType || !itemId) {
    throw new BadRequestError("userId, itemType, and itemId are required.");
  }

  if (await shortlistRepository.remove(userId, itemType, itemId)) {
    return { isShortlisted: false };
  }

  await shortlistRepository.add(userId, itemType, itemId, (note || "").slice(0, 300));
  return { isShortlisted: true };
}

export async function getShortlistIds(userId: string): Promise<{ memberIds: string[]; startupIds: string[] }> {
  if (!userId) return { memberIds: [], startupIds: [] };
  const shortlists = await shortlistRepository.findByUser(userId);
  const memberIds = shortlists.filter((s) => s.itemType === "USER").map((s) => s.itemId);
  const startupIds = shortlists.filter((s) => s.itemType === "STARTUP").map((s) => s.itemId);
  return { memberIds, startupIds };
}

export async function getShortlist(userId: string): Promise<any> {
  if (!userId) return { members: [], startups: [] };

  const entries = await shortlistRepository.findByUser(userId);
  const userEntryMap = new Map();
  const startupEntryMap = new Map();

  entries.forEach((e) => {
    if (e.itemType === "USER") userEntryMap.set(e.itemId, e);
    if (e.itemType === "STARTUP") startupEntryMap.set(e.itemId, e);
  });

  const memberIds = Array.from(userEntryMap.keys());
  const startupIds = Array.from(startupEntryMap.keys());

  const [rawMembers, rawStartups] = await Promise.all([
    discoveryRepository.findMembersByIds(memberIds),
    discoveryRepository.findStartupsByIds(startupIds),
  ]);

  const members = rawMembers.map((member: any) => {
    const isOwner = member.userId._id === userId;
    const obj = { ...member };
    if (!isOwner) {
      if (obj.privacy?.hideYear) delete obj.year;
      if (obj.privacy?.hideBranch) delete obj.branch;
    }
    const entry = userEntryMap.get(member._id);
    obj.shortlistNote = entry?.note || "";
    obj.shortlistedAt = entry?.createdAt;
    return obj;
  });

  const startups = rawStartups.map((startup: any) => {
    const isMember =
      startup.ownerId._id === userId || startup.teamMembers.some((m: any) => m.userId === userId);

    const obj = { ...startup };
    if (obj.visibility === "STEALTH" && !isMember) {
      delete obj.problem;
      delete obj.solution;
      delete obj.links;
    }
    const entry = startupEntryMap.get(startup._id);
    obj.shortlistNote = entry?.note || "";
    obj.shortlistedAt = entry?.createdAt;
    return obj;
  });

  return { members, startups };
}
