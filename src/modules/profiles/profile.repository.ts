import { and, asc, eq, type SQL } from "drizzle-orm";
import { getDb } from "../../database/client.ts";
import { runQuery } from "../../database/run-query.ts";
import { profiles, startupMembers, type NewProfile } from "../../database/schema/index.ts";
import { withItem, withoutItem } from "../../database/sql-helpers.ts";
import { calculateProfileCompletion } from "../../shared/helpers/profileCompletion.helper.ts";
import { effectiveCity, effectiveSkills, normalizeKey } from "../../shared/helpers/peopleKeys.helper.ts";
import type { IPastWork, IProfile } from "../../shared/types/database.types.ts";

/**
 * Profile repository providing data-access methods for builder profiles.
 *
 * Some columns are worked out from the others: the completion percentage, the
 * builder badge and the People search keys. Every write here ends with
 * refresh(), which keeps them up to date.
 */

export type ProfileChanges = Partial<Omit<NewProfile, "_id" | "userId">>;

// The account and startups that belong to a profile, loaded in the same query
const RELATED = {
  account: { columns: { _id: true, email: true, role: true } },
  memberships: {
    columns: { _id: true, startupId: true, role: true },
    with: { startup: { columns: { name: true, stage: true } } },
    orderBy: () => [asc(startupMembers.joinedDate), asc(startupMembers._id)],
  },
} as const;

const queryRows = (where?: SQL, orderBy: SQL[] = [asc(profiles._id)]) =>
  runQuery(getDb().query.profiles.findMany({ where, orderBy, with: RELATED }));

type ProfileRow = Awaited<ReturnType<typeof queryRows>>[number];

/**
 * Turns a row into the profile the app uses. With populateAuth, userId becomes
 * the account ({ _id, email, role }) instead of only its id.
 */
function toProfile(row: ProfileRow, populateAuth = false): IProfile {
  const { account, memberships, cityKey: _cityKey, skillKeys: _skillKeys, ...profile } = row;
  return {
    ...profile,
    userId: populateAuth ? (account as any) : profile.userId,
    linkedStartups: memberships.map(({ startup, ...membership }) => ({ ...membership, ...startup })),
  };
}

/**
 * Find a profile by userId.
 */
export async function findByUserId(userId: string, populateAuth = false): Promise<IProfile | null> {
  const [row] = await queryRows(eq(profiles.userId, userId));
  return row ? toProfile(row, populateAuth) : null;
}

/**
 * Find a profile by its _id.
 */
export async function findById(profileId: string, populateAuth = false): Promise<IProfile | null> {
  const [row] = await queryRows(eq(profiles._id, profileId));
  return row ? toProfile(row, populateAuth) : null;
}

/**
 * Find every profile matching a condition, each with its account.
 */
export async function findMany(where?: SQL, orderBy?: SQL[]): Promise<IProfile[]> {
  const rows = await queryRows(where, orderBy);
  return rows.map((row) => toProfile(row, true));
}

/**
 * Recalculate the columns that depend on others, save them if they changed,
 * and return the profile.
 */
export async function refresh(userId: string, populateAuth = false): Promise<IProfile | null> {
  const [row] = await queryRows(eq(profiles.userId, userId));
  if (!row) return null;

  const { completionPercentage, isBuilder } = calculateProfileCompletion(toProfile(row));
  const current = {
    profileCompletionPercentage: completionPercentage,
    isBuilder,
    builderBadgeAwardedAt: isBuilder && !row.isBuilder ? new Date() : row.builderBadgeAwardedAt,
    cityKey: normalizeKey(effectiveCity(row)),
    skillKeys: effectiveSkills(row).map(normalizeKey),
  };

  const isUpToDate = Object.entries(current).every(
    ([field, value]) => JSON.stringify(value) === JSON.stringify(row[field as keyof typeof current])
  );
  if (!isUpToDate) {
    // Not an edit by the user, so updatedAt stays the same. If it changed since
    // the profile was read, a newer edit is recalculating these columns itself.
    await runQuery(
      getDb()
        .update(profiles)
        .set({ ...current, updatedAt: row.updatedAt })
        .where(and(eq(profiles.userId, userId), eq(profiles.updatedAt, row.updatedAt)))
    );
  }

  return toProfile({ ...row, ...current }, populateAuth);
}

/**
 * Create a new profile.
 */
export async function create(data: NewProfile): Promise<IProfile> {
  await runQuery(getDb().insert(profiles).values(data), "This account already has a profile.");
  return (await refresh(data.userId)) as IProfile;
}

/**
 * Return the account's profile, creating it first if it doesn't exist. Safe to
 * call twice at once: the second call finds the profile the first one made.
 */
export async function findOrCreate(data: NewProfile, populateAuth = false): Promise<IProfile> {
  await runQuery(getDb().insert(profiles).values(data).onConflictDoNothing({ target: profiles.userId }));
  return (await refresh(data.userId, populateAuth)) as IProfile;
}

/**
 * Update some fields of a profile, or return null if there is no profile.
 */
export async function updateByUserId(userId: string, changes: ProfileChanges): Promise<IProfile | null> {
  await runQuery(
    getDb()
      .update(profiles)
      .set({ ...changes, updatedAt: new Date() })
      .where(eq(profiles.userId, userId))
  );
  return refresh(userId);
}

/**
 * Update some fields of a profile, creating it first if it doesn't exist.
 */
export async function upsertByUserId(userId: string, changes: ProfileChanges): Promise<IProfile> {
  await runQuery(
    getDb()
      .insert(profiles)
      .values({ ...changes, userId })
      .onConflictDoUpdate({ target: profiles.userId, set: { ...changes, updatedAt: new Date() } })
  );
  return (await refresh(userId)) as IProfile;
}

/**
 * Add one project to the portfolio.
 */
export async function addPastWork(userId: string, work: IPastWork): Promise<IProfile | null> {
  await runQuery(
    getDb()
      .update(profiles)
      .set({ pastWork: withItem(profiles.pastWork, work) })
      .where(eq(profiles.userId, userId))
  );
  return refresh(userId);
}

/**
 * Remove one project from the portfolio.
 */
export async function removePastWork(userId: string, workId: string): Promise<IProfile | null> {
  await runQuery(
    getDb()
      .update(profiles)
      .set({ pastWork: withoutItem(profiles.pastWork, workId) })
      .where(eq(profiles.userId, userId))
  );
  return refresh(userId);
}

const profileRepository = {
  findByUserId,
  findById,
  findMany,
  refresh,
  create,
  findOrCreate,
  updateByUserId,
  upsertByUserId,
  addPastWork,
  removePastWork,
};

export default profileRepository;
