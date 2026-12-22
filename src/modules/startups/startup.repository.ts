import { and, asc, desc, eq, type SQL } from "drizzle-orm";
import { getDb } from "../../database/client.ts";
import { runQuery } from "../../database/run-query.ts";
import { startupMembers, startups, type NewStartup } from "../../database/schema/index.ts";
import { withItem, withoutItem } from "../../database/sql-helpers.ts";
import { generateId } from "../../shared/utils/id.utils.ts";
import type {
  IOpenRole,
  IStartup,
  IStartupInvitation,
  IStartupMilestone,
} from "../../shared/types/database.types.ts";

/**
 * Repository layer for startups and their teams. A change that touches both is
 * sent as one batch, so either all of it is saved or none of it.
 */

export type StartupChanges = Partial<Omit<NewStartup, "_id">>;

const ALREADY_MEMBER = "This user is already a member of the venture.";

// The owner and team of a startup, loaded in the same query
const RELATED = {
  owner: { columns: { _id: true, email: true } },
  members: {
    columns: { startupId: false },
    with: { user: { columns: { _id: true, email: true } } },
    orderBy: () => [asc(startupMembers.joinedDate), asc(startupMembers._id)],
  },
} as const;

const queryRows = (where?: SQL) =>
  runQuery(
    getDb().query.startups.findMany({
      where,
      orderBy: [desc(startups.createdAt), desc(startups._id)],
      with: RELATED,
    })
  );

type StartupRow = Awaited<ReturnType<typeof queryRows>>[number];

/**
 * Turns a row into the startup the app uses. The owner and team members are
 * ids, or accounts ({ _id, email }) for the ones that are populated.
 */
function toStartup(row: StartupRow, populate: { owner?: boolean; team?: boolean } = {}): IStartup {
  const { owner, members, ...startup } = row;
  return {
    ...startup,
    ownerId: populate.owner ? (owner as any) : startup.ownerId,
    teamMembers: members.map(({ user, ...member }) => ({
      ...member,
      userId: populate.team ? (user as any) : member.userId,
    })),
  };
}

/**
 * Find a startup by its _id. With populate, the owner and team include emails.
 */
export async function findById(startupId: string, populate = false): Promise<IStartup | null> {
  const [row] = await queryRows(eq(startups._id, startupId));
  return row ? toStartup(row, { owner: populate, team: populate }) : null;
}

/**
 * Find every startup matching a condition, newest first, each with its owner.
 */
export async function findMany(where?: SQL): Promise<IStartup[]> {
  const rows = await queryRows(where);
  return rows.map((row) => toStartup(row, { owner: true }));
}

/**
 * Create a startup with its owner as the first team member.
 */
export async function create(data: NewStartup): Promise<IStartup> {
  const startupId = generateId();
  await runQuery(
    getDb().batch([
      getDb().insert(startups).values({ ...data, _id: startupId }),
      getDb().insert(startupMembers).values({ startupId, userId: data.ownerId, role: "Founder" }),
    ])
  );
  return (await findById(startupId)) as IStartup;
}

/**
 * Update some fields of a startup and return the result.
 */
export async function updateById(startupId: string, changes: StartupChanges): Promise<IStartup> {
  await runQuery(
    getDb()
      .update(startups)
      .set({ ...changes, updatedAt: new Date() })
      .where(eq(startups._id, startupId))
  );
  return (await findById(startupId)) as IStartup;
}

/**
 * Record an invitation. When the person already has an account, they join the
 * team at the same time.
 */
export async function addInvitation(
  startupId: string,
  invitation: IStartupInvitation,
  memberUserId?: string
): Promise<IStartup> {
  const saveInvitation = getDb()
    .update(startups)
    .set({ invitations: withItem(startups.invitations, invitation) })
    .where(eq(startups._id, startupId));

  if (memberUserId) {
    const addMember = getDb()
      .insert(startupMembers)
      .values({ startupId, userId: memberUserId, role: invitation.role });
    await runQuery(getDb().batch([addMember, saveInvitation]), ALREADY_MEMBER);
  } else {
    await runQuery(saveInvitation);
  }
  return (await findById(startupId)) as IStartup;
}

/**
 * Take someone off the team.
 */
export async function removeMember(startupId: string, userId: string): Promise<IStartup> {
  await runQuery(
    getDb()
      .delete(startupMembers)
      .where(and(eq(startupMembers.startupId, startupId), eq(startupMembers.userId, userId)))
  );
  return (await findById(startupId)) as IStartup;
}

/**
 * Hand the startup to a new owner, who joins the team if they weren't on it.
 */
export async function transferTo(startupId: string, newOwnerId: string): Promise<IStartup> {
  await runQuery(
    getDb().batch([
      getDb().update(startups).set({ ownerId: newOwnerId }).where(eq(startups._id, startupId)),
      getDb()
        .insert(startupMembers)
        .values({ startupId, userId: newOwnerId, role: "Founder" })
        .onConflictDoNothing(),
    ])
  );
  return (await findById(startupId)) as IStartup;
}

/**
 * Add an open role.
 */
export async function addOpenRole(startupId: string, role: IOpenRole): Promise<IStartup> {
  await runQuery(
    getDb()
      .update(startups)
      .set({ openRoles: withItem(startups.openRoles, role) })
      .where(eq(startups._id, startupId))
  );
  return (await findById(startupId)) as IStartup;
}

/**
 * Remove an open role.
 */
export async function removeOpenRole(startupId: string, roleId: string): Promise<IStartup> {
  await runQuery(
    getDb()
      .update(startups)
      .set({ openRoles: withoutItem(startups.openRoles, roleId) })
      .where(eq(startups._id, startupId))
  );
  return (await findById(startupId)) as IStartup;
}

/**
 * Add a milestone to the timeline.
 */
export async function addMilestone(startupId: string, milestone: IStartupMilestone): Promise<IStartup> {
  await runQuery(
    getDb()
      .update(startups)
      .set({ milestones: withItem(startups.milestones, milestone) })
      .where(eq(startups._id, startupId))
  );
  return (await findById(startupId)) as IStartup;
}

const startupRepository = {
  findById,
  findMany,
  create,
  updateById,
  addInvitation,
  removeMember,
  transferTo,
  addOpenRole,
  removeOpenRole,
  addMilestone,
};

export default startupRepository;
