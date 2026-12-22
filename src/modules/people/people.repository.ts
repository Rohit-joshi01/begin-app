import { and, desc, eq, inArray, lt, notInArray, or, sql, type SQL } from "drizzle-orm";
import { getDb } from "../../database/client.ts";
import { runQuery } from "../../database/run-query.ts";
import { blocks, profiles, users } from "../../database/schema/index.ts";
import type { Viewer } from "./people.service.ts";

/**
 * Queries behind the People page.
 *
 * Every search here only returns people the viewer may see: finished
 * onboarding, active account, not the viewer and not blocked either way.
 */

export interface PageStart {
  /** 1 when the last person on the page before this one was a fit, otherwise 0. */
  fit: 0 | 1;
  id: string;
}

// Everything the public profile needs. Email and account details are never read.
const PERSON = {
  _id: profiles._id,
  fullName: profiles.fullName,
  college: profiles.college,
  city: profiles.city,
  branch: profiles.branch,
  year: profiles.year,
  bio: profiles.bio,
  hoursPerWeek: profiles.hoursPerWeek,
  currentGoal: profiles.currentGoal,
  skills: profiles.skills,
  joinerDetails: profiles.joinerDetails,
  pastWork: profiles.pastWork,
  companion: profiles.companion,
  role: profiles.role,
  privacy: profiles.privacy,
};

const isVisibleTo = (viewer: Viewer) =>
  and(
    eq(profiles.isOnboarded, true),
    eq(users.isActive, true),
    notInArray(profiles.userId, viewer.hiddenUserIds)
  );

/** 1 when computeFit() would find a reason for this person, otherwise 0. */
function fitFor(viewer: Viewer): SQL<0 | 1> {
  const mine = sql`(SELECT value FROM json_each(${JSON.stringify(viewer.skillKeys)}))`;
  const shared = sql`EXISTS (SELECT 1 FROM json_each(${profiles.skillKeys}) AS skill WHERE skill.value IN ${mine})`;
  const adds = sql`EXISTS (SELECT 1 FROM json_each(${profiles.skillKeys}) AS skill WHERE skill.value NOT IN ${mine})`;
  const complementary = viewer.isFounder ? and(inArray(profiles.role, ["JOINER", "BOTH"]), adds) : undefined;
  return sql<0 | 1>`(CASE WHEN ${or(shared, complementary)} THEN 1 ELSE 0 END)`;
}

/** Matches the start of any word in the name or in a skill. */
export function matchesSearch(q: string): SQL | undefined {
  if (!q) return undefined;
  const wordStart = ` ${q}`;
  return or(
    sql`instr(' ' || lower(${profiles.fullName}), ${wordStart}) > 0`,
    sql`EXISTS (SELECT 1 FROM json_each(${profiles.skillKeys}) AS skill WHERE instr(' ' || skill.value, ${wordStart}) > 0)`
  );
}

/**
 * One page of visible people: those who fit first, then the newest.
 */
export async function findPage(viewer: Viewer, where: SQL | undefined, limit: number, after?: PageStart) {
  const fit = fitFor(viewer);
  return runQuery(
    getDb()
      .select({ ...PERSON, fit })
      .from(profiles)
      .innerJoin(users, eq(users._id, profiles.userId))
      .where(
        and(
          isVisibleTo(viewer),
          where,
          after && or(sql`${fit} < ${after.fit}`, and(sql`${fit} = ${after.fit}`, lt(profiles._id, after.id)))
        )
      )
      .orderBy(desc(fit), desc(profiles._id))
      .limit(limit)
  );
}

/**
 * One person by profile id, or null if the viewer may not see them.
 */
export async function findVisible(viewer: Viewer, profileId: string) {
  const [person] = await runQuery(
    getDb()
      .select(PERSON)
      .from(profiles)
      .innerJoin(users, eq(users._id, profiles.userId))
      .where(and(isVisibleTo(viewer), eq(profiles._id, profileId)))
  );
  return person || null;
}

/**
 * Accounts this person blocked, or who blocked them.
 */
export async function findBlockedIds(userId: string): Promise<string[]> {
  const rows = await runQuery(
    getDb()
      .select()
      .from(blocks)
      .where(or(eq(blocks.blockerId, userId), eq(blocks.blockedId, userId)))
  );
  return rows.map((block) => (block.blockerId === userId ? block.blockedId : block.blockerId));
}

const peopleRepository = {
  findPage,
  findVisible,
  findBlockedIds,
};

export default peopleRepository;
