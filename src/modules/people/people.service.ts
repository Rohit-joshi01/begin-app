import { Buffer } from "node:buffer";
import { and, eq, ne, type SQL } from "drizzle-orm";
import { profiles } from "../../database/schema/index.ts";
import authRepository from "../auth/auth.repository.ts";
import profileRepository from "../profiles/profile.repository.ts";
import followRepository from "../discovery/follow.repository.ts";
import shortlistRepository from "../discovery/shortlist.repository.ts";
import peopleRepository, { matchesSearch } from "./people.repository.ts";
import { COMPANION_IDS } from "../../shared/constants/index.ts";
import { effectiveCity, effectiveSkills, normalizeKey } from "../../shared/helpers/peopleKeys.helper.ts";
import { isId } from "../../shared/utils/id.utils.ts";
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
const COMPANIONS = new Set<string>(COMPANION_IDS);

// ── Viewer ───────────────────────────────────────────────────────────────────

export interface Viewer {
  userId: string;
  profileId: string;
  college: string;
  cityKey: string;
  skillKeys: string[];
  isFounder: boolean;
  hiddenUserIds: string[];
}

export async function getViewer(userId: string): Promise<Viewer> {
  const [account, profile, blockedIds] = await Promise.all([
    authRepository.findById(userId),
    profileRepository.findByUserId(userId),
    peopleRepository.findBlockedIds(userId),
  ]);

  if (!account || !account.isActive) throw new UnauthorizedError("Please log in.");
  if (!profile || !profile.isOnboarded) throw new ForbiddenError("Finish onboarding first.");

  return {
    userId,
    profileId: profile._id,
    college: profile.college.trim(),
    cityKey: normalizeKey(effectiveCity(profile)),
    skillKeys: effectiveSkills(profile).map(normalizeKey),
    isFounder: profile.role === "FOUNDER" || profile.role === "BOTH",
    hiddenUserIds: [userId, ...blockedIds],
  };
}

// ── Filters ──────────────────────────────────────────────────────────────────

/** null = this tab can't have anyone for this viewer (e.g. no city known). */
function tabMatch(tab: PeopleTab, viewer: Viewer): SQL | undefined | null {
  const inMyCity = eq(profiles.cityKey, viewer.cityKey);
  switch (tab) {
    case "campus":
      return viewer.college ? eq(profiles.college, viewer.college) : null;
    case "nearby":
      return viewer.cityKey ? and(inMyCity, ne(profiles.college, viewer.college)) : null;
    case "city":
      return viewer.cityKey ? inMyCity : null;
    case "explore":
      return viewer.cityKey ? ne(profiles.cityKey, viewer.cityKey) : undefined;
  }
}

// ── Cursor (fit group + id, so paging never repeats or skips) ────────────────

interface Cursor { f: 0 | 1; id: string }

function encodeCursor(c: Cursor): string {
  return Buffer.from(JSON.stringify(c)).toString("base64url");
}

function decodeCursor(raw: string): Cursor {
  try {
    const c = JSON.parse(Buffer.from(raw, "base64url").toString("utf8"));
    if ((c.f === 0 || c.f === 1) && isId(c.id)) return c;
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

async function relationSets(viewer: Viewer, profileIds: string[]) {
  const [follows, saves] = await Promise.all([
    followRepository.findByFollower(viewer.userId, profileIds),
    shortlistRepository.findByUser(viewer.userId, profileIds),
  ]);
  return {
    following: new Set(follows.filter((f) => f.targetType === "USER").map((f) => f.targetId)),
    saved: new Set(saves.filter((s) => s.itemType === "USER").map((s) => s.itemId)),
  };
}

// ── Queries ──────────────────────────────────────────────────────────────────

export async function listPeople(viewer: Viewer, query: ListPeopleQuery) {
  const tab = tabMatch(query.tab, viewer);
  if (tab === null) return { people: [], nextCursor: null };

  const cursor = query.cursor ? decodeCursor(query.cursor) : null;
  const rows = await peopleRepository.findPage(
    viewer,
    and(tab, matchesSearch(query.q)),
    PAGE_SIZE + 1,
    cursor ? { fit: cursor.f, id: cursor.id } : undefined
  );
  const page = rows.slice(0, PAGE_SIZE);
  const last = page.at(-1);
  const nextCursor = rows.length > PAGE_SIZE && last ? encodeCursor({ f: last.fit, id: last._id }) : null;

  const { following, saved } = await relationSets(viewer, page.map((p) => p._id));
  return {
    people: page.map((p) => toPublicPerson(p, viewer, following.has(p._id), saved.has(p._id))),
    nextCursor,
  };
}

async function findVisible(viewer: Viewer, id: string) {
  const person = await peopleRepository.findVisible(viewer, id);
  if (!person) throw new NotFoundError("Person not found.");
  return person;
}

export async function getPerson(viewer: Viewer, id: string) {
  const person = await findVisible(viewer, id);
  const { following, saved } = await relationSets(viewer, [person._id]);
  return toPublicPerson(person, viewer, following.has(person._id), saved.has(person._id));
}

export type Relation = "follow" | "save";

/** Follow/save (idempotent: repeating or racing never makes duplicates). */
export async function setRelation(viewer: Viewer, id: string, relation: Relation, on: boolean): Promise<boolean> {
  if (viewer.profileId === id) {
    throw new BadRequestError(relation === "follow" ? "You can't follow yourself." : "You can't save yourself.");
  }

  // Undoing is allowed even if the person is no longer visible.
  if (on) await findVisible(viewer, id);
  else if (!isId(id)) throw new NotFoundError("Person not found.");

  const repository = relation === "follow" ? followRepository : shortlistRepository;
  if (on) await repository.add(viewer.userId, "USER", id);
  else await repository.remove(viewer.userId, "USER", id);
  return on;
}
