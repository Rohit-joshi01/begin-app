import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import cookieParser from "cookie-parser";
import express from "express";
import jwt from "jsonwebtoken";
import request from "supertest";
import { getDb } from "../src/database/client.ts";
import { users } from "../src/database/schema/index.ts";
import authRoutes from "../src/modules/auth/auth.routes.ts";
import * as authService from "../src/modules/auth/auth.service.ts";
import authRepository from "../src/modules/auth/auth.turso.repository.ts";
import { startTestDb, stopTestDb } from "./helpers/testDb.ts";

/**
 * Runs the real auth service and /me endpoint on the Turso repository.
 * Profiles are still on MongoDB, so they are replaced with an empty profile.
 */

vi.mock("../src/modules/auth/auth.repository.ts", () => import("../src/modules/auth/auth.turso.repository.ts"));
vi.mock("../src/modules/profiles/profile.repository.ts", () => {
  const profile = { fullName: "Asha Rao", isOnboarded: false };
  return { default: { create: async () => profile, findByUserId: async () => profile } };
});

const PASSWORD = "password123";

// Only the auth routes, because the full app still loads profiles from MongoDB
const app = express();
app.use(cookieParser());
app.use("/api/auth", authRoutes);

beforeAll(async () => {
  await startTestDb();
});

beforeEach(async () => {
  vi.restoreAllMocks();
  await getDb().delete(users);
});

afterAll(stopTestDb);

describe("auth repository", () => {
  it("stores emails in lowercase and finds them in any spelling", async () => {
    const created = await authRepository.create({ email: "  Asha@College.EDU " });
    expect(created.email).toBe("asha@college.edu");
    expect(await authRepository.findByEmail("ASHA@college.edu")).toEqual(created);
    expect(await authRepository.findById(created._id)).toEqual(created);
  });

  it("returns null when nothing matches", async () => {
    expect(await authRepository.findById("507f1f77bcf86cd799439011")).toBeNull();
    expect(await authRepository.findByEmail("nobody@college.edu")).toBeNull();
    expect(await authRepository.findByEmailWithPassword("nobody@college.edu")).toBeNull();
    expect(await authRepository.findByGoogleIdOrEmail("google-1", "nobody@college.edu")).toBeNull();
    expect(await authRepository.updateById("507f1f77bcf86cd799439011", { isActive: false })).toBeNull();
  });

  it("only returns the password hash when asked for it", async () => {
    const created = await authRepository.create({ email: "a@college.edu", passwordHash: "secret-hash" });
    const updated = await authRepository.updateById(created._id, { isEmailVerified: true });
    const found = await authRepository.findByEmail("a@college.edu");
    for (const account of [created, updated, found]) expect(account).not.toHaveProperty("passwordHash");

    const withPassword = await authRepository.findByEmailWithPassword("a@college.edu");
    expect(withPassword?.passwordHash).toBe("secret-hash");
  });

  it("prefers the Google id over the email", async () => {
    const google = await authRepository.create({ email: "old@college.edu", googleId: "google-1" });
    const other = await authRepository.create({ email: "new@college.edu" });
    expect((await authRepository.findByGoogleIdOrEmail("google-1", "new@college.edu"))?._id).toBe(google._id);
    expect((await authRepository.findByGoogleIdOrEmail("google-2", "new@college.edu"))?._id).toBe(other._id);
  });

  it("changes only the fields it is given", async () => {
    const created = await authRepository.create({ email: "a@college.edu", googleId: "google-1" });
    const updated = await authRepository.updateById(created._id, { isActive: false });
    expect(updated).toMatchObject({ email: "a@college.edu", googleId: "google-1", isActive: false });
  });

  it("never puts SQL or saved values in an error", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const taken = { email: "a@college.edu", passwordHash: "secret-hash" };
    await authRepository.create(taken);

    const duplicate = await authRepository.create(taken).catch((error) => error);
    expect(duplicate).toMatchObject({ name: "DuplicateRecordError", statusCode: 409 });
    expect(duplicate.message).toBe("An account with this email already exists. Please log in.");

    const broken = await authRepository
      .create({ email: "b@college.edu", passwordHash: "secret-hash", role: null as any })
      .catch((error) => error);
    expect(broken).toMatchObject({ name: "DatabaseConstraintError", statusCode: 500 });
    expect(broken.message).not.toMatch(/insert|secret-hash|b@college/i);
  });
});

describe("auth service on Turso", () => {
  it("signs up and logs in with the same account", async () => {
    const signup = await authService.register("asha@college.edu", PASSWORD);
    const login = await authService.login("asha@college.edu", PASSWORD);
    expect(login.user._id).toBe(signup.user._id);
    expect(jwt.decode(login.token)).toMatchObject({ userId: signup.user._id, email: "asha@college.edu", role: "USER" });

    await expect(authService.login("asha@college.edu", "wrong")).rejects.toMatchObject({ statusCode: 401 });
    await expect(authService.login("nobody@college.edu", PASSWORD)).rejects.toMatchObject({ statusCode: 404 });
  });

  it("creates one account when the same signup arrives twice at once", async () => {
    const results = await Promise.allSettled([
      authService.register("asha@college.edu", PASSWORD),
      authService.register("asha@college.edu", PASSWORD),
    ]);
    const failed = results.filter((result) => result.status === "rejected");
    expect(failed).toHaveLength(1);
    expect(failed[0].reason).toMatchObject({ statusCode: 409 });
    expect(await getDb().$count(users)).toBe(1);
  });

  it("links a Google sign-in to an existing account", async () => {
    const signup = await authService.register("asha@college.edu", PASSWORD);
    const google = await authService.authenticateWithGoogle({
      sub: "google-1",
      email: "Asha@College.edu",
      picture: "https://example.com/asha.png",
    });
    expect(google.user._id).toBe(signup.user._id);
    expect(google.user).toMatchObject({ googleId: "google-1", profileImageUrl: "https://example.com/asha.png" });

    // The password still works afterwards
    await expect(authService.login("asha@college.edu", PASSWORD)).resolves.toBeTruthy();
  });

  it("refuses an inactive account", async () => {
    const { user } = await authService.register("asha@college.edu", PASSWORD);
    await authRepository.updateById(String(user._id), { isActive: false });
    await expect(authService.login("asha@college.edu", PASSWORD)).rejects.toMatchObject({ statusCode: 403 });
  });
});

describe("GET /api/auth/me", () => {
  it("returns the logged-in account", async () => {
    const { user, token } = await authService.register("asha@college.edu", PASSWORD);
    const res = await request(app as any).get("/api/auth/me").set("Cookie", `token=${token}`);
    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ id: user._id, email: "asha@college.edu", role: "USER" });
    expect(JSON.stringify(res.body)).not.toContain("passwordHash");
  });

  it("keeps the login when the database fails, but clears an invalid one", async () => {
    const { token } = await authService.register("asha@college.edu", PASSWORD);
    vi.spyOn(authRepository, "findById").mockRejectedValue(new Error("connection lost at 10.0.0.1"));

    const failed = await request(app as any).get("/api/auth/me").set("Cookie", `token=${token}`);
    expect(failed.status).toBe(500);
    expect(failed.headers["set-cookie"]).toBeUndefined();
    expect(failed.body.message).not.toContain("10.0.0.1");

    const invalid = await request(app as any).get("/api/auth/me").set("Cookie", "token=not-a-token");
    expect(invalid.status).toBe(401);
    expect(invalid.headers["set-cookie"]?.[0]).toContain("token=;");
  });
});
