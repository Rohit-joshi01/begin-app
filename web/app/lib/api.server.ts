import {
  authUserSchema,
  peopleListResponseSchema,
  publicPersonSchema,
  type AuthProfile,
  type PeopleListResponse,
  type PeopleTab,
  type ProfileEditInput,
  type PublicPerson,
  type AuthApiResponse,
  type AuthMeResponse,
  type AuthSessionResponse,
  type AuthUser,
  type CompanionId,
  type LoginAuthInput,
  type OnboardingProfileInput,
  type OnboardingRole,
  type PullUpAChairInput,
  type PullUpAChairResponse,
  type SignupAuthInput,
} from "@shared";

const API_BASE_URL =
  process.env.BEGIN_API_URL?.replace(/\/$/, "") || "http://localhost:8000";

export interface ServerFetchResult<T> {
  data: T;
  setCookieHeaders: string[];
  status: number;
  /** True when the backend bounced the request to its login page. */
  loggedOut?: boolean;
}

function extractSetCookies(headers: Headers): string[] {
  if (typeof headers.getSetCookie === "function") {
    return headers.getSetCookie();
  }
  const single = headers.get("set-cookie");
  return single ? [single] : [];
}

export function appendSetCookies(
  target: Headers,
  setCookieHeaders: string[],
): Headers {
  for (const cookie of setCookieHeaders) {
    target.append("Set-Cookie", cookie);
  }
  return target;
}

/**
 * Server-side fetch to the Express backend, used by loaders and actions.
 * Keeps the browser same-origin (no CORS), forwards the Cookie and client IP
 * headers, and returns Set-Cookie headers so the route can pass them back.
 * Never throws: network failures come back as a 503 with a friendly message.
 */
async function backendFetch<T>(
  request: Request,
  path: string,
  init: RequestInit = {},
): Promise<ServerFetchResult<T>> {
  const headers = new Headers(init.headers);
  const incomingCookie = request.headers.get("cookie");
  if (incomingCookie) {
    headers.set("cookie", incomingCookie);
  }
  const forwardedFor = request.headers.get("x-forwarded-for");
  if (forwardedFor) {
    headers.set("x-forwarded-for", forwardedFor);
  }
  if (!headers.has("content-type") && init.body) {
    headers.set("content-type", "application/json");
  }

  try {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers,
      redirect: "manual",
    });

    const setCookieHeaders = extractSetCookies(response.headers);
    const location = response.headers.get("location") || "";

    if (
      response.status >= 300 &&
      response.status < 400 &&
      location.includes("/auth/login")
    ) {
      return {
        status: 401,
        loggedOut: true,
        setCookieHeaders,
        data: {
          success: false,
          message: "Session expired. Please log in again.",
        } as T,
      };
    }

    const contentType = response.headers.get("content-type") || "";
    const ok = response.status < 400;
    const data = contentType.includes("application/json")
      ? ((await response.json()) as T)
      : ({
          success: ok,
          message: ok ? "" : "Unexpected response from server.",
        } as T);

    return { status: response.status, setCookieHeaders, data };
  } catch {
    return {
      status: 503,
      setCookieHeaders: [],
      data: {
        success: false,
        message: "Could not reach the server. Please try again.",
      } as T,
    };
  }
}

const authFetch = <T>(request: Request, path: string, init?: RequestInit) =>
  backendFetch<T>(request, `/api/auth${path}`, init);

const apiFetch = <T>(request: Request, path: string, init?: RequestInit) =>
  backendFetch<T>(request, `/api${path}`, init);

const onboardingFetch = <T>(
  request: Request,
  path: string,
  init?: RequestInit,
) => backendFetch<T>(request, `/onboarding${path}`, init);

export async function getCurrentUser(request: Request): Promise<{
  user: AuthUser | null;
  setCookieHeaders: string[];
}> {
  const result = await authFetch<AuthMeResponse>(request, "/me", {
    method: "GET",
  });

  if (result.status !== 200 || !result.data.success) {
    return { user: null, setCookieHeaders: result.setCookieHeaders };
  }

  const parsed = authUserSchema.safeParse(result.data.user);
  if (!parsed.success) {
    console.error("Unexpected /api/auth/me payload", parsed.error.issues);
    return { user: null, setCookieHeaders: result.setCookieHeaders };
  }

  return { user: parsed.data, setCookieHeaders: result.setCookieHeaders };
}

export function getGoogleAuthRedirectUrl(): string {
  return `${API_BASE_URL}/api/auth/google`;
}

export async function signupWithPassword(
  request: Request,
  input: SignupAuthInput,
): Promise<ServerFetchResult<AuthSessionResponse>> {
  return authFetch<AuthSessionResponse>(request, "/signup", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function loginWithPassword(
  request: Request,
  input: LoginAuthInput,
): Promise<ServerFetchResult<AuthSessionResponse>> {
  return authFetch<AuthSessionResponse>(request, "/login", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function logoutAuth(
  request: Request,
): Promise<ServerFetchResult<AuthApiResponse>> {
  return authFetch<AuthApiResponse>(request, "/logout", {
    method: "POST",
  });
}

export async function saveOnboardingRole(
  request: Request,
  role: OnboardingRole,
) {
  return onboardingFetch<AuthApiResponse & { nextStep?: string }>(
    request,
    "/role",
    {
      method: "POST",
      body: JSON.stringify({ role }),
    },
  );
}

export async function saveOnboardingProfile(
  request: Request,
  profile: OnboardingProfileInput,
) {
  return onboardingFetch<AuthApiResponse & { nextStep?: string }>(
    request,
    "/profile",
    {
      method: "POST",
      body: JSON.stringify({
        ...profile,
        hoursPerWeek:
          profile.hoursPerWeek === "" || profile.hoursPerWeek === undefined
            ? null
            : Number(profile.hoursPerWeek),
      }),
    },
  );
}

export async function saveOnboardingCompanion(
  request: Request,
  companion: CompanionId | null,
) {
  return onboardingFetch<
    AuthApiResponse & {
      companion?: CompanionId | null;
      companionPromptSeen?: boolean;
      nextStep?: string;
    }
  >(request, "/companion", {
    method: "POST",
    body: JSON.stringify({ companion }),
  });
}

/**
 * TODO(backend): Implement POST /api/v1/waitlist/chair (or /api/v1/auth/waitlist)
 * in the Express/Hono backend to persist college email + joining role
 * ({ email, role: "founder" | "builder" | "curious" }) and return
 * { success: true, message, email, role }.
 *
 * Until that endpoint exists in /src, this is mocked behind api.server.ts
 * so /src remains untouched.
 */
export async function submitPullUpAChair(
  _request: Request,
  input: PullUpAChairInput,
): Promise<ServerFetchResult<PullUpAChairResponse>> {
  return {
    status: 200,
    setCookieHeaders: [],
    data: {
      success: true,
      message: `Saved ${input.email} as ${input.role}. We will send your campus invite when your gate opens.`,
      email: input.email,
      role: input.role,
      mocked: true,
    },
  };
}

// ─── People ──────────────────────────────────────────────────────────────────

/** Result of a call whose payload is checked against a schema. */
export type ApiResult<T> =
  | { ok: true; data: T; status: number }
  | { ok: false; status: number; message: string };

function unexpected(status: number): { ok: false; status: number; message: string } {
  return { ok: false, status, message: "Something went wrong. Please try again." };
}

type ApiErrorBody = { success?: boolean; message?: string };

export async function listPeople(
  request: Request,
  params: { tab: PeopleTab; q?: string; cursor?: string | null },
): Promise<ApiResult<PeopleListResponse>> {
  const search = new URLSearchParams({ tab: params.tab });
  if (params.q) search.set("q", params.q);
  if (params.cursor) search.set("cursor", params.cursor);

  const result = await apiFetch<unknown>(request, `/people?${search}`);
  if (result.status !== 200) {
    const body = result.data as ApiErrorBody;
    return { ok: false, status: result.status, message: body?.message || unexpected(result.status).message };
  }
  const parsed = peopleListResponseSchema.safeParse(result.data);
  if (!parsed.success) {
    console.error("Unexpected /api/people payload", parsed.error.issues);
    return unexpected(502);
  }
  return { ok: true, status: 200, data: parsed.data };
}

export async function getPerson(
  request: Request,
  id: string,
): Promise<ApiResult<PublicPerson>> {
  const result = await apiFetch<{ person?: unknown } & ApiErrorBody>(
    request,
    `/people/${encodeURIComponent(id)}`,
  );
  if (result.status !== 200) {
    return { ok: false, status: result.status, message: result.data?.message || unexpected(result.status).message };
  }
  const parsed = publicPersonSchema.safeParse(result.data.person);
  if (!parsed.success) {
    console.error("Unexpected /api/people/:id payload", parsed.error.issues);
    return unexpected(502);
  }
  return { ok: true, status: 200, data: parsed.data };
}

export type PersonRelation = "follow" | "save";

/** Follow/save (on=true) or undo (on=false). Idempotent on the backend. */
export async function setPersonRelation(
  request: Request,
  id: string,
  relation: PersonRelation,
  on: boolean,
): Promise<ApiResult<boolean>> {
  const key = relation === "follow" ? "following" : "saved";
  const result = await apiFetch<Record<string, unknown> & ApiErrorBody>(
    request,
    `/people/${encodeURIComponent(id)}/${relation}`,
    { method: on ? "PUT" : "DELETE" },
  );
  if (result.status !== 200 || typeof result.data[key] !== "boolean") {
    return { ok: false, status: result.status, message: result.data?.message || unexpected(result.status).message };
  }
  return { ok: true, status: 200, data: result.data[key] as boolean };
}

// ─── Profile ─────────────────────────────────────────────────────────────────

export async function updateMyProfile(
  request: Request,
  input: Partial<ProfileEditInput>,
): Promise<ApiResult<AuthProfile>> {
  const result = await apiFetch<{ profile?: AuthProfile } & ApiErrorBody>(
    request,
    "/profile/me",
    {
      method: "PATCH",
      body: JSON.stringify({
        ...input,
        ...(input.hoursPerWeek !== undefined
          ? { hoursPerWeek: input.hoursPerWeek === "" ? null : Number(input.hoursPerWeek) }
          : {}),
      }),
    },
  );
  if (result.status !== 200 || !result.data.profile) {
    return { ok: false, status: result.status, message: result.data?.message || unexpected(result.status).message };
  }
  return { ok: true, status: 200, data: result.data.profile };
}
