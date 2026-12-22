import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import app from "../src/app.ts";
import { isId } from "../src/shared/utils/id.utils.ts";
import { startTestDb, stopTestDb } from "./helpers/testDb.ts";

describe("Auth, /me, Onboarding, and Companion API", () => {
  const testEmail = `ts-test-${Date.now()}@college.edu`;
  const testPassword = "password123";
  const agent = request(app as any);
  let authCookie = "";

  beforeAll(async () => {
    await startTestDb();
  });

  afterAll(stopTestDb);

  it("GET /api/auth/me returns 401 and clears cookie when missing or invalid", async () => {
    const resMissing = await agent.get("/api/auth/me");
    expect(resMissing.status).toBe(401);
    expect(resMissing.headers["set-cookie"]?.[0]).toContain("token=;");

    const resInvalid = await agent
      .get("/api/auth/me")
      .set("Cookie", "token=invalid.jwt.token");
    expect(resInvalid.status).toBe(401);
    expect(resInvalid.headers["set-cookie"]?.[0]).toContain("token=;");
  });

  it("POST /api/auth/signup creates user with email+password and sets cookie", async () => {
    const res = await agent
      .post("/api/auth/signup")
      .send({ email: testEmail, password: testPassword });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.nextStep).toBe("/onboarding/role");
    const setCookie = res.headers["set-cookie"]?.[0];
    expect(setCookie).toContain("token=");
    authCookie = setCookie.split(";")[0];
  });

  it("POST /api/auth/login rejects wrong password and accepts valid password", async () => {
    const bad = await agent
      .post("/api/auth/login")
      .send({ email: testEmail, password: "wrongpassword" });
    expect(bad.status).toBe(401);

    const good = await agent
      .post("/api/auth/login")
      .send({ email: testEmail, password: testPassword });
    expect(good.status).toBe(200);
    expect(good.body.success).toBe(true);
  });

  it("GET /api/auth/google/callback redirects to /auth/login with error on denial or missing code", async () => {
    const denied = await agent.get("/api/auth/google/callback?error=access_denied");
    expect(denied.status).toBe(302);
    expect(denied.headers.location).toContain("/auth/login?error=");

    const missingCode = await agent.get("/api/auth/google/callback");
    expect(missingCode.status).toBe(302);
    expect(missingCode.headers.location).toContain("/auth/login?error=");
  });

  it("GET /api/auth/me returns user and profile when authenticated", async () => {
    const res = await agent
      .get("/api/auth/me")
      .set("Cookie", authCookie);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.user.email).toBe(testEmail);
    expect(res.body.user.isOnboarded).toBe(false);
    expect(res.body.user.profile).toBeTruthy();
  });

  it("Onboarding role, profile validation (college list), and companion flow work end-to-end", async () => {
    const roleRes = await agent
      .post("/onboarding/role")
      .set("Cookie", authCookie)
      .send({ role: "FOUNDER" });
    expect(roleRes.status).toBe(200);
    expect(roleRes.body.nextStep).toBe("/onboarding/profile");

    const badCollege = await agent
      .post("/onboarding/profile")
      .set("Cookie", authCookie)
      .send({ fullName: "Aarav", college: "Unknown University" });
    expect(badCollege.status).toBe(400);

    const profileRes = await agent
      .post("/onboarding/profile")
      .set("Cookie", authCookie)
      .send({
        fullName: "Aarav Menon",
        college: "IIT Delhi",
        city: "New Delhi",
        branch: "Computer Science",
        year: "Third year",
        skills: ["Design", "React"],
        hoursPerWeek: 8,
        currentGoal: "Looking for a co-founder",
        startupName: "Canteen queue",
        stage: "Building",
      });
    expect(profileRes.status).toBe(200);
    expect(profileRes.body.success).toBe(true);

    const compSkip = await agent
      .post("/onboarding/companion")
      .set("Cookie", authCookie)
      .send({ companion: null });
    expect(compSkip.status).toBe(200);
    expect(compSkip.body.companion).toBeNull();
    expect(compSkip.body.companionPromptSeen).toBe(true);

    const compKeep = await agent
      .post("/onboarding/companion")
      .set("Cookie", authCookie)
      .send({ companion: "sana" });
    expect(compKeep.status).toBe(200);
    expect(compKeep.body.companion).toBe("sana");

    const meAfter = await agent
      .get("/api/auth/me")
      .set("Cookie", authCookie);
    expect(meAfter.status).toBe(200);
    expect(meAfter.body.user.isOnboarded).toBe(true);
    expect(meAfter.body.user.profile.fullName).toBe("Aarav Menon");
    expect(meAfter.body.user.profile.city).toBe("New Delhi");
    expect(meAfter.body.user.profile.companion).toBe("sana");
    expect(meAfter.body.user.profile.companionPromptSeen).toBe(true);
    expect(isId(meAfter.body.user.id)).toBe(true);
  });
});
