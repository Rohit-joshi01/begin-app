import { data, redirect } from "react-router";
import {
  loginAuthSchema,
  signupAuthSchema,
  type AuthUser,
} from "@shared";
import {
  appendSetCookies,
  getCurrentUser,
  loginWithPassword,
  signupWithPassword,
} from "~/lib/api.server";

export function resolveAuthenticatedRedirect(user: AuthUser): string {
  if (!user.isOnboarded) {
    return user.profile?.role ? "/onboarding/profile" : "/onboarding/role";
  }
  if (!user.profile?.companionPromptSeen) {
    return "/onboarding/companion";
  }
  return "/app";
}

export async function guestOnlyLoader(request: Request) {
  const { user, setCookieHeaders } = await getCurrentUser(request);
  const headers = appendSetCookies(new Headers(), setCookieHeaders);

  if (user) {
    throw redirect(resolveAuthenticatedRedirect(user), { headers });
  }

  return data(null, { headers });
}

export async function requireAuthLoader(request: Request) {
  const { user, setCookieHeaders } = await getCurrentUser(request);
  const headers = appendSetCookies(new Headers(), setCookieHeaders);

  if (!user) {
    throw redirect("/login", { headers });
  }

  return data({ user }, { headers });
}

export async function requireOnboardedAppLoader(request: Request) {
  const { user, setCookieHeaders } = await getCurrentUser(request);
  const headers = appendSetCookies(new Headers(), setCookieHeaders);

  if (!user) {
    throw redirect("/login", { headers });
  }

  const next = resolveAuthenticatedRedirect(user);
  if (next !== "/app") {
    throw redirect(next, { headers });
  }

  return data({ user }, { headers });
}

export async function requireOnboardingStepLoader(
  request: Request,
  step: "role" | "profile" | "companion",
) {
  const { user, setCookieHeaders } = await getCurrentUser(request);
  const headers = appendSetCookies(new Headers(), setCookieHeaders);

  if (!user) {
    throw redirect("/login", { headers });
  }

  if (step === "role" && user.isOnboarded) {
    throw redirect(resolveAuthenticatedRedirect(user), { headers });
  }

  if (step === "profile") {
    if (!user.profile?.role) {
      throw redirect("/onboarding/role", { headers });
    }
    if (user.isOnboarded) {
      throw redirect(resolveAuthenticatedRedirect(user), { headers });
    }
  }

  if (step === "companion" && !user.isOnboarded) {
    throw redirect(resolveAuthenticatedRedirect(user), { headers });
  }

  return data({ user }, { headers });
}

export async function passwordAuthAction(
  request: Request,
  mode: "signup" | "login",
) {
  const formData = await request.formData();
  const raw = {
    email: formData.get("email"),
    password: formData.get("password"),
  };

  const parsed =
    mode === "signup"
      ? signupAuthSchema.safeParse(raw)
      : loginAuthSchema.safeParse(raw);

  if (!parsed.success) {
    return data(
      {
        success: false,
        message: parsed.error.issues[0]?.message || "Check your email and password.",
      },
      { status: 400 },
    );
  }

  const result =
    mode === "signup"
      ? await signupWithPassword(request, parsed.data)
      : await loginWithPassword(request, parsed.data);

  const headers = appendSetCookies(new Headers(), result.setCookieHeaders);

  if (result.status >= 200 && result.status < 300 && result.data.success) {
    const target =
      result.data.nextStep === "/onboarding/role"
        ? "/onboarding/role"
        : "/app";
    return redirect(target, { headers });
  }

  return data(
    {
      success: false,
      message: result.data.message || "Authentication failed.",
    },
    { status: result.status, headers },
  );
}
