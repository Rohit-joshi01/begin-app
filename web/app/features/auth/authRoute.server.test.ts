import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeUser } from "~/test/fixtures";
import * as api from "~/lib/api.server";
import {
  guestOnlyLoader,
  passwordAuthAction,
  requireOnboardedAppLoader,
  requireOnboardingStepLoader,
  resolveAuthenticatedRedirect,
} from "./authRoute.server";

vi.mock("~/lib/api.server", async (importOriginal) => ({
  ...(await importOriginal<typeof api>()),
  getCurrentUser: vi.fn(),
  signupWithPassword: vi.fn(),
  loginWithPassword: vi.fn(),
}));

const getCurrentUser = vi.mocked(api.getCurrentUser);
const request = new Request("http://localhost/");

/** Runs a loader that is expected to throw a redirect and returns its target. */
async function redirectTarget(promise: Promise<unknown>): Promise<string | null> {
  try {
    await promise;
    return null;
  } catch (thrown) {
    if (thrown instanceof Response) return thrown.headers.get("Location");
    throw thrown;
  }
}

function signedInAs(user: ReturnType<typeof makeUser> | null) {
  getCurrentUser.mockResolvedValue({ user, setCookieHeaders: [] });
}

beforeEach(() => {
  getCurrentUser.mockReset();
  vi.mocked(api.signupWithPassword).mockReset();
  vi.mocked(api.loginWithPassword).mockReset();
});

describe("resolveAuthenticatedRedirect", () => {
  it.each([
    ["no role yet", makeUser({ isOnboarded: false }, { role: null }), "/onboarding/role"],
    ["no profile at all", makeUser({ isOnboarded: false }, null), "/onboarding/role"],
    ["role but no profile", makeUser({ isOnboarded: false }), "/onboarding/profile"],
    ["companion prompt unseen", makeUser({}, { companionPromptSeen: false }), "/onboarding/companion"],
    ["fully onboarded", makeUser(), "/app"],
  ])("%s -> %s", (_label, user, expected) => {
    expect(resolveAuthenticatedRedirect(user)).toBe(expected);
  });
});

describe("loaders", () => {
  it("guestOnlyLoader sends signed-in users onward", async () => {
    signedInAs(makeUser());
    expect(await redirectTarget(guestOnlyLoader(request))).toBe("/app");
  });

  it("guestOnlyLoader lets guests through", async () => {
    signedInAs(null);
    expect(await redirectTarget(guestOnlyLoader(request))).toBeNull();
  });

  it("requireOnboardedAppLoader sends guests to login", async () => {
    signedInAs(null);
    expect(await redirectTarget(requireOnboardedAppLoader(request))).toBe("/login");
  });

  it("requireOnboardedAppLoader sends unfinished users back to onboarding", async () => {
    signedInAs(makeUser({ isOnboarded: false }));
    expect(await redirectTarget(requireOnboardedAppLoader(request))).toBe("/onboarding/profile");
  });

  it("forwards Set-Cookie headers from the backend on redirect", async () => {
    getCurrentUser.mockResolvedValue({ user: null, setCookieHeaders: ["token=; Max-Age=0"] });
    try {
      await requireOnboardedAppLoader(request);
      expect.unreachable();
    } catch (thrown) {
      expect((thrown as Response).headers.get("Set-Cookie")).toBe("token=; Max-Age=0");
    }
  });

  it.each([
    ["profile", makeUser({ isOnboarded: false }, { role: null }), "/onboarding/role"],
    ["profile", makeUser(), "/app"],
    ["role", makeUser(), "/app"],
    ["companion", makeUser({ isOnboarded: false }), "/onboarding/profile"],
  ] as const)("step %s redirects when it does not apply", async (step, user, expected) => {
    signedInAs(user);
    expect(await redirectTarget(requireOnboardingStepLoader(request, step))).toBe(expected);
  });

  it("allows revisiting the companion step after onboarding", async () => {
    signedInAs(makeUser());
    expect(await redirectTarget(requireOnboardingStepLoader(request, "companion"))).toBeNull();
  });
});

describe("passwordAuthAction", () => {
  const post = (fields: Record<string, string>) => {
    const body = new FormData();
    for (const [k, v] of Object.entries(fields)) body.set(k, v);
    return new Request("http://localhost/login", { method: "POST", body });
  };

  it("validates email and password before calling the backend", async () => {
    const result = await passwordAuthAction(post({ email: "nope", password: "123" }), "signup");
    expect(result).toMatchObject({ init: { status: 400 } });
    expect(api.signupWithPassword).not.toHaveBeenCalled();
  });

  it("redirects new users to onboarding with the session cookie", async () => {
    vi.mocked(api.signupWithPassword).mockResolvedValue({
      status: 201,
      setCookieHeaders: ["token=abc; HttpOnly"],
      data: { success: true, message: "ok", nextStep: "/onboarding/role" },
    });

    const res = (await passwordAuthAction(
      post({ email: "a@example.com", password: "password123" }),
      "signup",
    )) as Response;

    expect(res.headers.get("Location")).toBe("/onboarding/role");
    expect(res.headers.get("Set-Cookie")).toBe("token=abc; HttpOnly");
    expect(api.signupWithPassword).toHaveBeenCalledWith(expect.any(Request), {
      email: "a@example.com",
      password: "password123",
    });
  });

  it("passes backend errors through", async () => {
    vi.mocked(api.loginWithPassword).mockResolvedValue({
      status: 401,
      setCookieHeaders: [],
      data: { success: false, message: "Invalid email or password." },
    });
    const result = await passwordAuthAction(
      post({ email: "a@example.com", password: "wrongpassword" }),
      "login",
    );
    expect(result).toMatchObject({
      data: { success: false, message: "Invalid email or password." },
      init: { status: 401 },
    });
  });
});
