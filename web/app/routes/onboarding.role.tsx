import { useState } from "react";
import { data, redirect, useFetcher } from "react-router";
import { onboardingRoleEnum, type OnboardingRole } from "@shared";
import type { Route } from "./+types/onboarding.role";
import { Button } from "~/components/ui";
import { buildSeoMeta } from "~/lib/seo";
import { appendSetCookies, saveOnboardingRole } from "~/lib/api.server";
import { requireOnboardingStepLoader } from "~/features/auth/authRoute.server";
import { OnboardingShell } from "~/features/onboarding/OnboardingShell";

const ROLE_OPTIONS: Array<{
  id: OnboardingRole;
  title: string;
  description: string;
}> = [
  {
    id: "FOUNDER",
    title: "Founder",
    description: "I have a problem or venture I am building.",
  },
  {
    id: "JOINER",
    title: "Builder",
    description: "I want to join a team and help build.",
  },
  {
    id: "BOTH",
    title: "Both",
    description: "I am building something and open to helping others.",
  },
];

export function meta({ location }: Route.MetaArgs) {
  return buildSeoMeta({
    title: "Choose your role — Begin",
    path: location.pathname,
    noIndex: true,
  });
}

export async function loader({ request }: Route.LoaderArgs) {
  return requireOnboardingStepLoader(request, "role");
}

export async function action({ request }: Route.ActionArgs) {
  const formData = await request.formData();
  const parsed = onboardingRoleEnum.safeParse(formData.get("role"));

  if (!parsed.success) {
    return data(
      { success: false, message: "Please pick a role to continue." },
      { status: 400 },
    );
  }

  const result = await saveOnboardingRole(request, parsed.data);
  const headers = appendSetCookies(new Headers(), result.setCookieHeaders);

  if (result.loggedOut) {
    return redirect("/login", { headers });
  }

  if (result.status === 200 && result.data.success) {
    return redirect("/onboarding/profile", { headers });
  }

  return data(result.data, { status: result.status, headers });
}

export default function OnboardingRolePage({
  loaderData,
}: Route.ComponentProps) {
  const { user } = loaderData;
  const fetcher = useFetcher<{ success: boolean; message?: string }>();
  const [selectedRole, setSelectedRole] = useState<OnboardingRole | null>(
    user.profile?.role ?? null,
  );

  const isSubmitting = fetcher.state !== "idle";

  const handleContinue = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRole || isSubmitting) return;
    fetcher.submit({ role: selectedRole }, { method: "post" });
  };

  return (
    <OnboardingShell stepLabel="Step 1 of 3">
      <h1 className="type-section text-[32px] leading-[38px] text-ink text-center">
        How are you joining?
      </h1>
      <p className="mt-2 text-[14px] text-secondary text-center">
        You can change this later as your work evolves.
      </p>

      <form onSubmit={handleContinue} className="mt-7 space-y-3">
        <div role="radiogroup" aria-label="Your role on Begin" className="space-y-3">
          {ROLE_OPTIONS.map((option) => {
            const active = selectedRole === option.id;
            return (
              <button
                key={option.id}
                type="button"
                role="radio"
                aria-checked={active}
                disabled={isSubmitting}
                onClick={() => setSelectedRole(option.id)}
                className={[
                  "w-full rounded-[12px] border p-4 text-left cursor-pointer",
                  "transition-colors duration-[200ms]",
                  active
                    ? "border-ink bg-paper"
                    : "border-line bg-white hover:border-ink/50",
                ].join(" ")}
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[15px] font-semibold text-ink">
                    {option.title}
                  </span>
                  <span
                    aria-hidden="true"
                    className={[
                      "w-4 h-4 rounded-full border flex items-center justify-center",
                      active ? "border-ink bg-ink" : "border-line bg-white",
                    ].join(" ")}
                  >
                    {active ? (
                      <span className="w-1.5 h-1.5 rounded-full bg-white" />
                    ) : null}
                  </span>
                </div>
                <p className="mt-1 text-[13px] text-secondary">
                  {option.description}
                </p>
              </button>
            );
          })}
        </div>

        {fetcher.data && !fetcher.data.success && fetcher.data.message ? (
          <p
            role="alert"
            className="rounded-[8px] border border-tomato bg-paper px-3.5 py-2.5 text-[13px] font-medium text-ink"
          >
            {fetcher.data.message}
          </p>
        ) : null}

        <div className="pt-2">
          <Button
            type="submit"
            variant="primary"
            size="lg"
            disabled={!selectedRole || isSubmitting}
            className="w-full"
          >
            {isSubmitting ? "Saving..." : "Continue"}
          </Button>
        </div>
      </form>
    </OnboardingShell>
  );
}
