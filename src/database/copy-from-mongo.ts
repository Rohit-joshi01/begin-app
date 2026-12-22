import { getTableColumns, type InferInsertModel } from "drizzle-orm";
import type { SQLiteTable } from "drizzle-orm/sqlite-core";
import { effectiveCity, effectiveSkills, normalizeKey } from "../shared/helpers/peopleKeys.helper.ts";
import { generateId } from "../shared/utils/id.utils.ts";
import { sanitizeEmail } from "../shared/utils/string.utils.ts";
import type { Database } from "./client.ts";
import { runQuery } from "./run-query.ts";
import { blocks, follows, posts, profiles, shortlists, startupMembers, startups, users } from "./schema/index.ts";

/**
 * One-time copy of the MongoDB data into Turso. Ids and password hashes stay
 * the same, so links and logins keep working. Delete this with MongoDB.
 *
 * Run it with `npm run db:copy`, or see what it would do first with
 * `npm run db:copy -- --dry-run`.
 */

/** Raw MongoDB documents, by collection name. */
export type MongoData = Record<string, any[]>;

export const COLLECTIONS = ["auths", "profiles", "startups", "follows", "shortlists", "blocks", "posts"];

// In this order, because each table may only point at rows that already exist
const TABLES = { users, profiles, startups, startupMembers, follows, shortlists, blocks, posts };

type TableName = keyof typeof TABLES;
export type TursoRows = { [Name in TableName]: InferInsertModel<(typeof TABLES)[Name]>[] };

// Lists whose items need an id of their own, for example to delete one of them
const LISTS_WITH_IDS = ["pastWork", "invitations", "openRoles", "milestones"];

// Now stored in startup_members instead
const MOVED_FIELDS = ["teamMembers", "linkedStartups"];

const isMissing = (value: unknown): boolean => value === undefined || value === null;

/** Turns ObjectIds into strings and dates into ISO text, as JSON columns store them. */
const toJson = (value: unknown): any => JSON.parse(JSON.stringify(value));

/**
 * Converts one document to a table row. Missing fields are left out, so the
 * table fills in its default, like Mongoose did when it loaded a document.
 */
function toRow(doc: any, table: SQLiteTable): any {
  const row: any = {};

  for (const [field, column] of Object.entries(getTableColumns(table))) {
    const value = doc[field];
    if (isMissing(value)) continue;

    if (column.dataType === "json") {
      const json = toJson(value);
      row[field] = Array.isArray(json) ? json : { ...(column.default as object), ...json };
    } else if (column.dataType === "date") {
      row[field] = new Date(value);
    } else {
      row[field] = column.dataType === "string" ? String(value) : value;
    }
  }

  for (const list of LISTS_WITH_IDS) {
    if (row[list]) row[list] = row[list].map((item: any) => ({ ...item, _id: item._id || generateId() }));
  }
  // A MongoDB id contains the time it was created
  if ("createdAt" in getTableColumns(table) && !row.createdAt) {
    row.createdAt = new Date(parseInt(row._id.slice(0, 8), 16) * 1000);
  }
  return row;
}

/**
 * Works out every Turso row without writing anything. Whatever can't be
 * copied is explained in `notes`, so nothing disappears silently.
 */
export function prepareRows(data: MongoData): { rows: TursoRows; notes: string[] } {
  const notes = new Set<string>();

  const convert = (collection: string, table: SQLiteTable): any[] => {
    const columns = getTableColumns(table);
    return (data[collection] ?? []).map((doc) => {
      for (const field of Object.keys(doc)) {
        if (!(field in columns) && field !== "__v" && !MOVED_FIELDS.includes(field)) {
          notes.add(`${collection}: the old field "${field}" is not used any more, left out`);
        }
      }
      return toRow(doc, table);
    });
  };

  const accounts = convert("auths", users).map((user) => ({ ...user, email: sanitizeEmail(user.email) }));
  const accountIds = new Set(accounts.map((user) => user._id));

  /** Drops rows that point at an account that no longer exists. */
  const withAccount = (collection: string, rows: any[], fields: string[]): any[] =>
    rows.filter((row) => {
      const missing = fields.find((field) => !accountIds.has(row[field]));
      if (missing) notes.add(`${collection}: ${row._id} skipped, its ${missing} has no account`);
      return !missing;
    });

  const ventures = withAccount("startups", convert("startups", startups), ["ownerId"]);
  const ventureIds = new Set(ventures.map((startup) => startup._id));

  const members: any[] = [];
  const memberKeys = new Set<string>();
  for (const startup of data.startups ?? []) {
    if (!ventureIds.has(String(startup._id))) continue;

    for (const member of startup.teamMembers ?? []) {
      const key = `${startup._id} ${member.userId}`;
      if (memberKeys.has(key)) {
        notes.add(`startups: ${startup._id} lists member ${member.userId} twice, kept once`);
      } else if (!accountIds.has(String(member.userId))) {
        notes.add(`startups: ${startup._id} lost member ${member.userId}, who has no account`);
      } else {
        memberKeys.add(key);
        members.push({
          _id: String(member._id ?? generateId()),
          startupId: String(startup._id),
          userId: String(member.userId),
          role: member.role || "Team Member",
          joinedDate: new Date(member.joinedDate ?? startup.createdAt ?? Date.now()),
        });
      }
    }
  }

  for (const profile of data.profiles ?? []) {
    for (const linked of profile.linkedStartups ?? []) {
      if (!memberKeys.has(`${linked.startupId} ${profile.userId}`)) {
        notes.add(`profiles: ${profile._id} links to "${linked.name}" without being on its team, link left out`);
      }
    }
  }

  const people = withAccount("profiles", convert("profiles", profiles), ["userId"]).map((profile) => ({
    ...profile,
    cityKey: normalizeKey(effectiveCity(profile)),
    skillKeys: effectiveSkills(profile).map(normalizeKey),
  }));

  return {
    rows: {
      users: accounts,
      profiles: people,
      startups: ventures,
      startupMembers: members,
      follows: withAccount("follows", convert("follows", follows), ["followerId"]),
      shortlists: withAccount("shortlists", convert("shortlists", shortlists), ["userId"]),
      blocks: withAccount("blocks", convert("blocks", blocks), ["blockerId", "blockedId"]),
      posts: convert("posts", posts),
    },
    notes: [...notes],
  };
}

/**
 * Writes the rows in a single batch, so either everything is copied or nothing
 * is, and then checks the counts. It refuses to add to existing data.
 */
export async function copyRows(db: Database, rows: TursoRows): Promise<void> {
  for (const [name, table] of Object.entries(TABLES)) {
    const count = await runQuery(db.$count(table));
    if (count > 0) throw new Error(`Turso already has ${count} rows in ${name}. Nothing was copied.`);
  }

  const inserts: any[] = [];
  for (const [name, table] of Object.entries(TABLES)) {
    const tableRows: any[] = rows[name as TableName];
    // SQLite limits how many values one statement can hold
    for (let i = 0; i < tableRows.length; i += 100) {
      inserts.push(db.insert(table).values(tableRows.slice(i, i + 100)));
    }
  }
  if (inserts.length === 0) return;

  await runQuery(
    db.batch(inserts as [any, ...any[]]),
    "Two records share a value that must be unique, such as an email. Nothing was copied."
  );

  for (const [name, table] of Object.entries(TABLES)) {
    const count = await runQuery(db.$count(table));
    const expected = rows[name as TableName].length;
    if (count !== expected) throw new Error(`${name} has ${count} rows after the copy, expected ${expected}.`);
  }
}
