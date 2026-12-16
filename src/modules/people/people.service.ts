import { Buffer } from "node:buffer";
import { Types, type PipelineStage } from "mongoose";
import colleges from "../../../shared/colleges.json" with { type: "json" };
import Auth from "../auth/models/auth.model.ts";
import Profile, { COMPANION_IDS } from "../profiles/models/profile.model.ts";
import Follow from "../discovery/models/follow.model.ts";
import Shortlist from "../discovery/models/shortlist.model.ts";
import Block from "./models/block.model.ts";
import { escapeRegex } from "../../shared/utils/string.utils.ts";
import {
  BadRequestError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} from "../../shared/errors/index.ts";
import type { ListPeopleQuery, PeopleTab } from "./people.validation.ts";

/**
 * People directory: who you can discover, why you might fit, and your
 * private follow/save state. A person is identified by their profile id
 * (the same id the discovery module uses for follows and shortlists).
 *
 * Visible = finished onboarding, account exists and is active, not you, and
 * no block in either direction. Only public profile fields leave this module:
 * never email, account role, isActive, the FOUNDER/JOINER/BOTH role or
 * founder details.
 */

export const PAGE_SIZE = 20;

const PAST_WORK_LINK_TYPES = ["GitHub", "Behance", "Portfolio", "Figma", "Live Demo", "Other"];
const COLLEGE_CITIES: { name: string; city: string }[] = colleges;
const COLLEGE_CITY = new Map(COLLEGE_CITIES.map((c) => [c.name, c.city]));
const COMPANIONS = new Set<string>(COMPANION_IDS.filter(Boolean) as string[]);

// ── Normalisation (case and spacing never matter; spelling does) ─────────────

export function normalizeKey(value: unknown): string {
  return String(value ?? "").trim().replace(/\s+/g, " ").toLowerCase();
}

/** The person's own city, or their college's city when they left it blank. */
export function effectiveCity(p: { city?: string | null; college?: string | null }): string {
  return (p.city ?? "").trim() || COLLEGE_CITY.get(p.college ?? "") || "";
}

/** Skills as the person wrote them (first spelling wins), from either field. */
export function effectiveSkills(p: { skills?: string[] | null; joinerDetails?: { skills?: string[] | null } | null }): string[] {
  const source = p.skills?.length ? p.skills : (p.joinerDetails?.skills ?? []);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of source) {
    const display = String(raw ?? "").trim().replace(/\s+/g, " ");
    const key = display.toLowerCase();
    if (key && !seen.has(key)) {
      seen.add(key);
      out.push(display);
    }
  }
  return out;
}

// The same normalisation as aggregation expressions, so the database filters
// on exactly the keys the code above produces.
function normExpr(input: unknown) {
  return {
    $trim: {
      input: {
        $reduce: {
          input: {
            $filter: {
              input: { $split: [{ $toLower: { $trim: { input: { $ifNull: [input, ""] } } } }, " "] },
              as: "part",
              cond: { $ne: ["$$part", ""] },
            },
          },
          initialValue: "",
          in: { $concat: ["$$value", " ", "$$this"] },
        },
      },
    },
  };
}

const cityKeyExpr = {
  $let: {
    vars: { own: normExpr("$city") },
    in: {
      $cond: [
        { $ne: ["$$own", ""] },
        "$$own",
        normExpr({
          $arrayElemAt: [
            {
              $map: {
                input: {
                  $filter: {
                    input: { $literal: COLLEGE_CITIES },
                    as: "c",
                    cond: { $eq: ["$$c.name", "$college"] },
                  },
                },
                as: "c",
                in: "$$c.city",
              },
            },
            0,
          ],
        }),
      ],
    },
  },
};

const skillKeysExpr = {
  $setUnion: [
    {
      $filter: {
        input: {
          $map: {
            input: {
              $cond: [
                { $gt: [{ $size: { $ifNull: ["$skills", []] } }, 0] },
                "$skills",
                { $ifNull: ["$joinerDetails.skills", []] },
              ],
            },
            as: "s",
            in: normExpr("$$s"),
          },
        },
        as: "k",
        cond: { $ne: ["$$k", ""] },
      },
    },
    [],
  ],
};

// ── Viewer ───────────────────────────────────────────────────────────────────

export interface Viewer {
  userId: Types.ObjectId;
  profileId: Types.ObjectId;
  college: string;
  cityKey: string;
  skillKeys: string[];
  isFounder: boolean;
  hiddenUserIds: Types.ObjectId[];
}

export async function getViewer(userId: string): Promise<Viewer> {
  if (!Types.ObjectId.isValid(userId)) throw new UnauthorizedError("Please log in.");
  const id = new Types.ObjectId(userId);

  const [account, profile, blocks] = await Promise.all([
    Auth.findById(id).select("isActive").lean(),
    Profile.findOne({ userId: id }).lean(),
    Block.find({ $or: [{ blockerId: id }, { blockedId: id }] }).select("blockerId blockedId").lean(),
  ]);

  if (!account || !account.isActive) throw new UnauthorizedError("Please log in.");
  if (!profile || !profile.isOnboarded) throw new ForbiddenError("Finish onboarding first.");

  const hiddenUserIds = [id, ...blocks.map((b) => (b.blockerId.equals(id) ? b.blockedId : b.blockerId))];

  return {
    userId: id,
    profileId: profile._id as Types.ObjectId,
    college: (profile.college ?? "").trim(),
    cityKey: normalizeKey(effectiveCity(profile as any)),
    skillKeys: effectiveSkills(profile as any).map(normalizeKey),
    isFounder: profile.role === "FOUNDER" || profile.role === "BOTH",
    hiddenUserIds,
  };
}

// ── Filters ──────────────────────────────────────────────────────────────────

/** null = this tab can't have anyone for this viewer (e.g. no city known). */
function tabMatch(tab: PeopleTab, viewer: Viewer): Record<string, unknown> | null {
  switch (tab) {
    case "campus":
      return viewer.college ? { college: viewer.college } : null;
    case "nearby":
      return viewer.cityKey ? { _cityKey: viewer.cityKey, college: { $ne: viewer.college } } : null;
    case "city":
      return viewer.cityKey ? { _cityKey: viewer.cityKey } : null;
    case "explore":
      return viewer.cityKey ? { _cityKey: { $ne: viewer.cityKey } } : {};
  }
}

/** Matches the start of any word in the name or in a skill. */
function searchMatch(q: string): Record<string, unknown> {
  if (!q) return {};
  const pattern = new RegExp(`(^|\\s)${escapeRegex(q)}`, "i");
  return { $or: [{ fullName: pattern }, { _skillKeys: pattern }] };
}

function hasFitExpr(viewer: Viewer) {
  const mine = { $literal: viewer.skillKeys };
  const shared = { $gt: [{ $size: { $setIntersection: ["$_skillKeys", mine] } }, 0] };
  const complementary = viewer.isFounder
    ? {
        $and: [
          { $in: ["$role", ["JOINER", "BOTH"]] },
          { $gt: [{ $size: { $setDifference: ["$_skillKeys", mine] } }, 0] },
        ],
      }
    : false;
  return { $cond: [{ $or: [shared, complementary] }, 1, 0] };
}

/** Visible people matching `match`, with derived keys and the fit flag. */
function visiblePipeline(viewer: Viewer, preMatch: Record<string, unknown>, postMatch: Record<string, unknown>): PipelineStage[] {
  return [
    { $match: { ...preMatch, isOnboarded: true, userId: { $nin: viewer.hiddenUserIds } } },
    { $addFields: { _cityKey: cityKeyExpr, _skillKeys: skillKeysExpr } },
    { $match: postMatch },
    {
      $lookup: {
        from: Auth.collection.name,
        localField: "userId",
        foreignField: "_id",
        pipeline: [{ $match: { isActive: true } }, { $project: { _id: 1 } }],
        as: "_account",
      },
    },
    { $match: { "_account.0": { $exists: true } } },
    { $addFields: { _fit: hasFitExpr(viewer) } },
  ];
}

const OUTPUT_FIELDS = {
  userId: 1, fullName: 1, college: 1, city: 1, branch: 1, year: 1, bio: 1,
  hoursPerWeek: 1, currentGoal: 1, skills: 1, "joinerDetails.skills": 1,
  pastWork: 1, companion: 1, role: 1, privacy: 1, _fit: 1,
};

// ── Cursor (fit group + id, so paging never repeats or skips) ────────────────

interface Cursor { f: 0 | 1; id: string }

function encodeCursor(c: Cursor): string {
  return Buffer.from(JSON.stringify(c)).toString("base64url");
}

function decodeCursor(raw: string): Cursor {
  try {
    const c = JSON.parse(Buffer.from(raw, "base64url").toString("utf8"));
    if ((c.f === 0 || c.f === 1) && typeof c.id === "string" && Types.ObjectId.isValid(c.id)) return c;
  } catch {
    // fall through
  }
  throw new BadRequestError("Invalid cursor.");
}

// ── Output ───────────────────────────────────────────────────────────────────

export interface FitReason {
  kind: "shared" | "complementary";
  skills: string[];
  text: string;
  short: string;
}

function listText(items: string[], max = 3): string {
  const shown = items.slice(0, max);
  const rest = items.length - shown.length;
  if (rest > 0) return `${shown.join(", ")} and ${rest} more`;
  if (shown.length <= 1) return shown[0] ?? "";
  return `${shown.slice(0, -1).join(", ")} and ${shown.at(-1)}`;
}

/** Why you might fit, from real data only; [] when nothing applies. */
export function computeFit(personSkills: string[], personRole: string | null | undefined, viewer: Pick<Viewer, "skillKeys" | "isFounder">): FitReason[] {
  const mine = new Set(viewer.skillKeys);
  const reasons: FitReason[] = [];

  const shared = personSkills.filter((s) => mine.has(normalizeKey(s)));
  if (shared.length) {
    reasons.push({
      kind: "shared",
      skills: shared,
      text: `You both work with ${listText(shared)}.`,
      short: `Shares ${listText(shared, 2)}`,
    });
  }

  if (viewer.isFounder && (personRole === "JOINER" || personRole === "BOTH")) {
    const extra = personSkills.filter((s) => !mine.has(normalizeKey(s)));
    if (extra.length) {
      reasons.push({
        kind: "complementary",
        skills: extra,
        text: `Can help with ${listText(extra)}, which you haven't listed.`,
        short: `Adds ${listText(extra, 2)}`,
      });
    }
  }

  return reasons;
}

function isHttpUrl(value: string): boolean {
  try {
    const u = new URL(value);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

function publicPastWork(items: any[] | undefined) {
  return (items ?? [])
    .map((w) => ({
      title: String(w?.title ?? "").trim().slice(0, 100),
      url: String(w?.url ?? "").trim(),
      linkType: PAST_WORK_LINK_TYPES.includes(w?.linkType) ? w.linkType : "Other",
      description: String(w?.description ?? "").trim().slice(0, 280),
    }))
    .filter((w) => w.title && w.url.length <= 300 && isHttpUrl(w.url));
}

export function toPublicPerson(doc: any, viewer: Viewer, isFollowing: boolean, isSaved: boolean) {
  const skills = effectiveSkills(doc);
  const hours = typeof doc.hoursPerWeek === "number" && Number.isFinite(doc.hoursPerWeek) ? doc.hoursPerWeek : null;
  return {
    id: String(doc._id),
    fullName: String(doc.fullName ?? "").trim(),
    college: String(doc.college ?? "").trim(),
    city: effectiveCity(doc),
    branch: doc.privacy?.hideBranch ? "" : String(doc.branch ?? "").trim(),
    year: doc.privacy?.hideYear ? "" : String(doc.year ?? "").trim(),
    bio: String(doc.bio ?? "").trim(),
    hoursPerWeek: hours,
    currentGoal: String(doc.currentGoal ?? "").trim(),
    skills,
    pastWork: publicPastWork(doc.pastWork),
    companion: COMPANIONS.has(doc.companion) ? doc.companion : null,
    isFollowing,
    isSaved,
    fit: computeFit(skills, doc.role, viewer),
  };
}

async function relationSets(viewer: Viewer, profileIds: Types.ObjectId[]) {
  const [follows, saves] = await Promise.all([
    Follow.find({ followerId: viewer.userId, targetType: "USER", targetId: { $in: profileIds } }).select("targetId").lean(),
    Shortlist.find({ userId: viewer.userId, itemType: "USER", itemId: { $in: profileIds } }).select("itemId").lean(),
  ]);
  return {
    following: new Set(follows.map((f) => String(f.targetId))),
    saved: new Set(saves.map((s) => String(s.itemId))),
  };
}

// ── Queries ──────────────────────────────────────────────────────────────────

export async function listPeople(viewer: Viewer, query: ListPeopleQuery) {
  const tab = tabMatch(query.tab, viewer);
  if (!tab) return { people: [], nextCursor: null };

  const stages = visiblePipeline(viewer, {}, { ...tab, ...searchMatch(query.q) });
  if (query.cursor) {
    const c = decodeCursor(query.cursor);
    const id = new Types.ObjectId(c.id);
    stages.push({ $match: { $or: [{ _fit: { $lt: c.f } }, { _fit: c.f, _id: { $lt: id } }] } });
  }
  stages.push({ $sort: { _fit: -1, _id: -1 } }, { $limit: PAGE_SIZE + 1 }, { $project: OUTPUT_FIELDS });

  const rows = await Profile.aggregate(stages);
  const page = rows.slice(0, PAGE_SIZE);
  const last = page.at(-1);
  const nextCursor = rows.length > PAGE_SIZE && last ? encodeCursor({ f: last._fit, id: String(last._id) }) : null;

  const { following, saved } = await relationSets(viewer, page.map((p) => p._id));
  return {
    people: page.map((p) => toPublicPerson(p, viewer, following.has(String(p._id)), saved.has(String(p._id)))),
    nextCursor,
  };
}

async function findVisible(viewer: Viewer, id: string) {
  if (!Types.ObjectId.isValid(id)) throw new NotFoundError("Person not found.");
  const [doc] = await Profile.aggregate([
    ...visiblePipeline(viewer, { _id: new Types.ObjectId(id) }, {}),
    { $project: OUTPUT_FIELDS },
  ]);
  if (!doc) throw new NotFoundError("Person not found.");
  return doc;
}

export async function getPerson(viewer: Viewer, id: string) {
  const doc = await findVisible(viewer, id);
  const { following, saved } = await relationSets(viewer, [doc._id]);
  return toPublicPerson(doc, viewer, following.has(String(doc._id)), saved.has(String(doc._id)));
}

export type Relation = "follow" | "save";

/** Follow/save (idempotent: repeating or racing never makes duplicates). */
export async function setRelation(viewer: Viewer, id: string, relation: Relation, on: boolean): Promise<boolean> {
  if (Types.ObjectId.isValid(id) && viewer.profileId.equals(id)) {
    throw new BadRequestError(relation === "follow" ? "You can't follow yourself." : "You can't save yourself.");
  }

  // Undoing is allowed even if the person is no longer visible.
  const target = on ? (await findVisible(viewer, id))._id : Types.ObjectId.isValid(id) ? new Types.ObjectId(id) : null;
  if (!target) throw new NotFoundError("Person not found.");

  const filter =
    relation === "follow"
      ? { model: Follow, where: { followerId: viewer.userId, targetType: "USER", targetId: target } }
      : { model: Shortlist, where: { userId: viewer.userId, itemType: "USER", itemId: target } };

  if (!on) {
    await (filter.model as any).deleteOne(filter.where);
    return false;
  }
  try {
    await (filter.model as any).updateOne(filter.where, { $setOnInsert: filter.where }, { upsert: true });
  } catch (error: any) {
    if (error?.code !== 11000) throw error; // a parallel request created it first
  }
  return true;
}
