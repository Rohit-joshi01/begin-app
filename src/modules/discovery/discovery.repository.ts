import { and, desc, eq, inArray, ne, notInArray, or, sql, type SQL } from "drizzle-orm";
import { getDb } from "../../database/client.ts";
import { profiles, startupMembers, startups } from "../../database/schema/index.ts";
import { contains, hasItem, someItemContains } from "../../database/sql-helpers.ts";
import profileRepository from "../profiles/profile.repository.ts";
import startupRepository from "../startups/startup.repository.ts";
import type { AvailabilityStatus, IProfile, IStartup, StartupStage } from "../../shared/types/database.types.ts";

/**
 * Searches behind the discovery pages. Empty filters are ignored.
 */

export interface MemberFilters {
  skill?: string;
  year?: string;
  branch?: string;
  availability?: string;
  lookingFor?: string;
}

export interface StartupFilters {
  industry?: string;
  stage?: string;
  hasOpenRoles?: string | boolean;
}

/** True for a startup with an open role that needs a skill like this one. */
const needsSkill = (text: string): SQL =>
  sql`EXISTS (
    SELECT 1 FROM json_each(${startups.openRoles}) AS role, json_each(role.value, '$.skillsNeeded') AS skill
    WHERE instr(lower(skill.value), lower(${text})) > 0
  )`;

const hasRoleTitled = (text: string): SQL =>
  sql`EXISTS (
    SELECT 1 FROM json_each(${startups.openRoles}) AS role
    WHERE instr(lower(json_extract(role.value, '$.title')), lower(${text})) > 0
  )`;

const hasOpenRole = sql`EXISTS (
    SELECT 1 FROM json_each(${startups.openRoles}) AS role WHERE json_extract(role.value, '$.status') = 'OPEN'
  )`;

/**
 * Onboarded members matching a keyword and filters, best profiles first.
 */
export async function searchMembers(query: string, filters: MemberFilters): Promise<IProfile[]> {
  const keyword = query.trim();
  const skill = filters.skill?.trim();
  const year = filters.year?.trim();
  const branch = filters.branch?.trim();
  const availability = filters.availability?.trim();
  const lookingFor = filters.lookingFor?.trim();

  return profileRepository.findMany(
    and(
      eq(profiles.isOnboarded, true),
      keyword
        ? or(
            contains(profiles.fullName, keyword),
            someItemContains(profiles.skills, keyword),
            contains(profiles.bio, keyword),
            someItemContains(profiles.lookingFor, keyword)
          )
        : undefined,
      skill ? hasItem(profiles.skills, skill) : undefined,
      year ? eq(profiles.year, year) : undefined,
      branch ? contains(profiles.branch, branch) : undefined,
      availability ? eq(profiles.availabilityStatus, availability as AvailabilityStatus) : undefined,
      lookingFor ? hasItem(profiles.lookingFor, lookingFor) : undefined
    ),
    [desc(profiles.isBuilder), desc(profiles.profileCompletionPercentage), desc(profiles.createdAt)]
  );
}

/**
 * Startups matching a keyword and filters, newest first.
 */
export async function searchStartups(query: string, filters: StartupFilters): Promise<IStartup[]> {
  const keyword = query.trim();
  const industry = filters.industry?.trim();
  const stage = filters.stage?.trim();

  return startupRepository.findMany(
    and(
      eq(startups.isArchived, false),
      keyword
        ? or(
            contains(startups.name, keyword),
            contains(startups.pitch, keyword),
            someItemContains(startups.industryTags, keyword),
            contains(startups.problem, keyword),
            hasRoleTitled(keyword),
            needsSkill(keyword)
          )
        : undefined,
      industry ? hasItem(startups.industryTags, industry) : undefined,
      stage ? eq(startups.stage, stage as StartupStage) : undefined,
      filters.hasOpenRoles === true || filters.hasOpenRoles === "true" ? hasOpenRole : undefined
    )
  );
}

/**
 * Every onboarded member except this one.
 */
export async function findOtherMembers(userId: string): Promise<IProfile[]> {
  return profileRepository.findMany(and(ne(profiles.userId, userId), eq(profiles.isOnboarded, true)));
}

/**
 * Every startup this person neither owns nor works on.
 */
export async function findOtherStartups(userId: string): Promise<IStartup[]> {
  const joined = getDb()
    .select({ startupId: startupMembers.startupId })
    .from(startupMembers)
    .where(eq(startupMembers.userId, userId));

  return startupRepository.findMany(
    and(eq(startups.isArchived, false), ne(startups.ownerId, userId), notInArray(startups._id, joined))
  );
}

export async function findMembersByIds(profileIds: string[]): Promise<IProfile[]> {
  return profileRepository.findMany(inArray(profiles._id, profileIds));
}

export async function findStartupsByIds(startupIds: string[]): Promise<IStartup[]> {
  return startupRepository.findMany(and(inArray(startups._id, startupIds), eq(startups.isArchived, false)));
}

const discoveryRepository = {
  searchMembers,
  searchStartups,
  findOtherMembers,
  findOtherStartups,
  findMembersByIds,
  findStartupsByIds,
};

export default discoveryRepository;
