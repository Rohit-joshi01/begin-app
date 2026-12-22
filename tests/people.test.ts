import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { and, eq, like, or } from "drizzle-orm";
import app from "../src/app.ts";
import { getDb } from "../src/database/client.ts";
import { blocks, follows, profiles, shortlists } from "../src/database/schema/index.ts";
import authRepository from "../src/modules/auth/auth.repository.ts";
import profileRepository, { type ProfileChanges } from "../src/modules/profiles/profile.repository.ts";
import { generateAuthToken } from "../src/modules/auth/auth.service.ts";
import { generateId } from "../src/shared/utils/id.utils.ts";
import { startTestDb, stopTestDb } from "./helpers/testDb.ts";

/** The People page end to end, on a private test database. */
const RUN = `${Date.now()}`;
const COLLEGE = `People Test College ${RUN}`;
const OTHER_COLLEGE = `People Other College ${RUN}`;
const CITY = `Testville ${RUN}`;
const agent = request(app as any);

async function makePerson(name: string, profile: ProfileChanges, account: { isActive?: boolean } = {}) {
  const auth = await authRepository.create({
    email: `people-${RUN}-${name.toLowerCase().replace(/\W+/g, "")}@example.com`,
    isEmailVerified: true,
    ...account,
  });
  const doc = await profileRepository.create({
    userId: auth._id,
    fullName: name,
    college: COLLEGE,
    city: CITY,
    isOnboarded: true,
    companionPromptSeen: true,
    ...profile,
  });
  const cookie = `token=${generateAuthToken(auth)}`;
  return { auth, profile: doc, id: doc._id, cookie };
}

let asha: Awaited<ReturnType<typeof makePerson>>;
let kabir: Awaited<ReturnType<typeof makePerson>>;
let dev: Awaited<ReturnType<typeof makePerson>>;
let sana: Awaited<ReturnType<typeof makePerson>>;
let farhan: Awaited<ReturnType<typeof makePerson>>;
let halfDone: Awaited<ReturnType<typeof makePerson>>;
let inactive: Awaited<ReturnType<typeof makePerson>>;
let blocker: Awaited<ReturnType<typeof makePerson>>;
let blockedByAsha: Awaited<ReturnType<typeof makePerson>>;

const ids = (people: { id: string }[]) => people.map((p) => p.id);

beforeAll(async () => {
  await startTestDb();

  asha = await makePerson("Asha Rao", {
    role: "FOUNDER",
    skills: ["React", "Go"],
    founderDetails: { startupName: "Secret Co", stage: "Idea" },
  });
  kabir = await makePerson("Kabir Shah", {
    role: "JOINER",
    skills: ["react ", "Figma"],
    year: "3rd Year",
    branch: "Design",
    privacy: { hideYear: true, hideBranch: false, allowIntroRequests: true },
    pastWork: [
      { _id: generateId(), title: "Portfolio", url: "https://kabir.example.com", linkType: "Portfolio" },
      { _id: generateId(), title: "Bad link", url: "javascript:alert(1)", linkType: "Other" },
    ],
  });
  dev = await makePerson("Dev Mehta", { role: "BOTH", skills: [], joinerDetails: { skills: ["Python"] } });
  sana = await makePerson("Sana Iqbal", {
    role: "FOUNDER",
    college: OTHER_COLLEGE,
    city: `  testville   ${RUN.toUpperCase()} `,
    skills: ["Rust"],
    currentGoal: "Ship an MVP",
    founderDetails: { startupName: "Hidden Startup", stage: "Idea" },
  });
  farhan = await makePerson("Farhan Ali", { role: "JOINER", college: OTHER_COLLEGE, city: `Elsewhere ${RUN}`, skills: ["Go"] });

  // Never visible to Asha:
  halfDone = await makePerson("Half Done", { isOnboarded: false, skills: ["React"] });
  inactive = await makePerson("Gone Inactive", { skills: ["React"] }, { isActive: false });
  blocker = await makePerson("Blocks Asha", { skills: ["React"] });
  blockedByAsha = await makePerson("Blocked By Asha", { skills: ["React"] });
  await getDb().insert(blocks).values([
    { blockerId: blocker.auth._id, blockedId: asha.auth._id },
    { blockerId: asha.auth._id, blockedId: blockedByAsha.auth._id },
  ]);
});

afterAll(stopTestDb);

describe("access", () => {
  it("needs a login (JSON 401, not a redirect)", async () => {
    const res = await agent.get("/api/people");
    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  it("needs finished onboarding (403)", async () => {
    const res = await agent.get("/api/people").set("Cookie", halfDone.cookie);
    expect(res.status).toBe(403);
    expect(res.body.message).toMatch(/onboarding/i);
  });

  it("refuses an inactive account (401)", async () => {
    const res = await agent.get("/api/people").set("Cookie", inactive.cookie);
    expect(res.status).toBe(401);
  });
});

describe("tabs", () => {
  it("My campus: same college only; never me, unfinished, inactive or blocked", async () => {
    const res = await agent.get("/api/people?tab=campus").set("Cookie", asha.cookie);
    expect(res.status).toBe(200);
    expect(ids(res.body.people).sort()).toEqual([kabir.id, dev.id].sort());
    for (const hidden of [asha.id, halfDone.id, inactive.id, blocker.id, blockedByAsha.id]) {
      expect(ids(res.body.people)).not.toContain(hidden);
    }
  });

  it("defaults to My campus", async () => {
    const res = await agent.get("/api/people").set("Cookie", asha.cookie);
    expect(ids(res.body.people).sort()).toEqual([kabir.id, dev.id].sort());
  });

  it("Nearby: same city (case and spaces ignored), other colleges", async () => {
    const res = await agent.get("/api/people?tab=nearby").set("Cookie", asha.cookie);
    expect(ids(res.body.people)).toEqual([sana.id]);
  });

  it("My city: everyone in the city including my campus", async () => {
    const res = await agent.get("/api/people?tab=city").set("Cookie", asha.cookie);
    expect(ids(res.body.people).sort()).toEqual([kabir.id, dev.id, sana.id].sort());
  });

  it("Explore: people outside my city", async () => {
    const res = await agent.get("/api/people?tab=explore").set("Cookie", asha.cookie);
    expect(ids(res.body.people)).toEqual([farhan.id]);
  });

  it("rejects an unknown tab", async () => {
    const res = await agent.get("/api/people?tab=everyone").set("Cookie", asha.cookie);
    expect(res.status).toBe(400);
  });
});

describe("why you might fit", () => {
  it("shared skills ignore case/spaces; founders see complementary skills", async () => {
    const res = await agent.get("/api/people?tab=city").set("Cookie", asha.cookie);
    const byId = Object.fromEntries(res.body.people.map((p: any) => [p.id, p]));

    expect(byId[kabir.id].fit).toEqual([
      { kind: "shared", skills: ["react"], text: "You both work with react.", short: "Shares react" },
      { kind: "complementary", skills: ["Figma"], text: "Can help with Figma, which you haven't listed.", short: "Adds Figma" },
    ]);
    // Skills fall back to joinerDetails.skills.
    expect(byId[dev.id].skills).toEqual(["Python"]);
    expect(byId[dev.id].fit.map((f: any) => f.kind)).toEqual(["complementary"]);
    // A founder with no shared skills: no invented reason.
    expect(byId[sana.id].fit).toEqual([]);
  });

  it("puts people who fit first, then newest", async () => {
    const res = await agent.get("/api/people?tab=city").set("Cookie", asha.cookie);
    expect(ids(res.body.people)).toEqual([dev.id, kabir.id, sana.id]);
  });
});

describe("search", () => {
  it.each([
    ["fig", "skill word start"],
    ["  KAB ", "name, case and spaces ignored"],
  ])("finds Kabir by %j (%s)", async (q) => {
    const res = await agent.get(`/api/people?tab=campus&q=${encodeURIComponent(q)}`).set("Cookie", asha.cookie);
    expect(ids(res.body.people)).toEqual([kabir.id]);
  });

  it("only matches the start of words", async () => {
    const res = await agent.get("/api/people?tab=campus&q=abir").set("Cookie", asha.cookie);
    expect(res.body.people).toEqual([]);
  });

  it("treats regex characters literally", async () => {
    const res = await agent.get(`/api/people?tab=campus&q=${encodeURIComponent("(.*")}`).set("Cookie", asha.cookie);
    expect(res.status).toBe(200);
    expect(res.body.people).toEqual([]);
  });

  it("caps the query at 50 characters", async () => {
    const res = await agent.get(`/api/people?q=${"a".repeat(51)}`).set("Cookie", asha.cookie);
    expect(res.status).toBe(400);
  });
});

describe("public fields only", () => {
  it("returns exactly the public shape and nothing private", async () => {
    const res = await agent.get("/api/people?tab=city").set("Cookie", asha.cookie);
    for (const person of res.body.people) {
      expect(Object.keys(person).sort()).toEqual(
        ["bio", "branch", "city", "college", "companion", "currentGoal", "fit", "fullName", "hoursPerWeek",
          "id", "isFollowing", "isSaved", "pastWork", "skills", "year"].sort(),
      );
    }
    const raw = JSON.stringify(res.body);
    for (const secret of ["@example.com", "isActive", "FOUNDER", "JOINER", "founderDetails", "Hidden Startup", "userId", "\"role\"", "privacy"]) {
      expect(raw).not.toContain(secret);
    }
  });

  it("respects privacy settings and drops unsafe links", async () => {
    const res = await agent.get(`/api/people/${kabir.id}`).set("Cookie", asha.cookie);
    expect(res.body.person.year).toBe("");
    expect(res.body.person.branch).toBe("Design");
    expect(res.body.person.pastWork).toEqual([
      { title: "Portfolio", url: "https://kabir.example.com", linkType: "Portfolio", description: "" },
    ]);
  });
});

describe("pagination", () => {
  it("pages without repeats or skips, fits first even when they are older", async () => {
    // Older people who fit, then newer people who don't.
    const fitting: string[] = [];
    const notFitting: string[] = [];
    for (let i = 0; i < 12; i++) fitting.push((await makePerson(`Fit ${i}`, { role: "JOINER", skills: ["React"] })).id);
    for (let i = 0; i < 18; i++) notFitting.push((await makePerson(`Other ${i}`, { role: "FOUNDER", skills: ["Cobol"] })).id);

    const seen: string[] = [];
    let cursor: string | null = null;
    let pages = 0;
    do {
      const url: string = `/api/people?tab=campus${cursor ? `&cursor=${cursor}` : ""}`;
      const res = await agent.get(url).set("Cookie", asha.cookie);
      expect(res.status).toBe(200);
      expect(res.body.people.length).toBeLessThanOrEqual(20);
      seen.push(...ids(res.body.people));
      cursor = res.body.nextCursor;
      pages++;
    } while (cursor && pages < 10);

    const expected = [kabir.id, dev.id, ...fitting, ...notFitting];
    expect(new Set(seen).size).toBe(seen.length);
    expect(seen.sort()).toEqual(expected.sort());
    expect(pages).toBe(2);

    // Re-read in order: every fitting person comes before every non-fitting one.
    const ordered: string[] = [];
    cursor = null;
    do {
      const res: any = await agent.get(`/api/people?tab=campus${cursor ? `&cursor=${cursor}` : ""}`).set("Cookie", asha.cookie);
      ordered.push(...ids(res.body.people));
      cursor = res.body.nextCursor;
    } while (cursor);
    const lastFit = Math.max(...[kabir.id, dev.id, ...fitting].map((id) => ordered.indexOf(id)));
    const firstOther = Math.min(...notFitting.map((id) => ordered.indexOf(id)));
    expect(lastFit).toBeLessThan(firstOther);

    await getDb().delete(profiles).where(or(like(profiles.fullName, "Fit %"), like(profiles.fullName, "Other %")));
  });

  it("rejects a tampered cursor", async () => {
    const res = await agent.get("/api/people?cursor=not-a-cursor").set("Cookie", asha.cookie);
    expect(res.status).toBe(400);
  });
});

describe("person detail", () => {
  it("returns a visible person", async () => {
    const res = await agent.get(`/api/people/${sana.id}`).set("Cookie", asha.cookie);
    expect(res.status).toBe(200);
    expect(res.body.person).toMatchObject({ id: sana.id, fullName: "Sana Iqbal", currentGoal: "Ship an MVP" });
  });

  it("404s for hidden people, myself, unknown and malformed ids", async () => {
    for (const id of [halfDone.id, inactive.id, blocker.id, blockedByAsha.id, asha.id, generateId(), "nope"]) {
      const res = await agent.get(`/api/people/${id}`).set("Cookie", asha.cookie);
      expect(res.status, id).toBe(404);
    }
  });
});

describe("follow and save", () => {
  it("parallel follows create one record, state shows on load, and it is private", async () => {
    const results = await Promise.all(
      Array.from({ length: 5 }, () => agent.put(`/api/people/${sana.id}/follow`).set("Cookie", asha.cookie)),
    );
    for (const r of results) expect(r.body).toEqual({ success: true, following: true });
    expect(await getDb().$count(follows, and(eq(follows.followerId, asha.auth._id), eq(follows.targetId, sana.id)))).toBe(1);

    const mine = await agent.get(`/api/people/${sana.id}`).set("Cookie", asha.cookie);
    expect(mine.body.person.isFollowing).toBe(true);
    const theirs = await agent.get(`/api/people/${sana.id}`).set("Cookie", kabir.cookie);
    expect(theirs.body.person.isFollowing).toBe(false);
  });

  it("unfollow is repeatable and leaves saves alone", async () => {
    await agent.put(`/api/people/${sana.id}/save`).set("Cookie", asha.cookie);
    for (let i = 0; i < 2; i++) {
      const res = await agent.delete(`/api/people/${sana.id}/follow`).set("Cookie", asha.cookie);
      expect(res.body).toEqual({ success: true, following: false });
    }
    const res = await agent.get(`/api/people/${sana.id}`).set("Cookie", asha.cookie);
    expect(res.body.person).toMatchObject({ isFollowing: false, isSaved: true });
    expect(await getDb().$count(shortlists, and(eq(shortlists.userId, asha.auth._id), eq(shortlists.itemId, sana.id)))).toBe(1);
  });

  it("refuses myself and people I can't see", async () => {
    const self = await agent.put(`/api/people/${asha.id}/follow`).set("Cookie", asha.cookie);
    expect(self.status).toBe(400);
    const blocked = await agent.put(`/api/people/${blocker.id}/save`).set("Cookie", asha.cookie);
    expect(blocked.status).toBe(404);
  });
});
