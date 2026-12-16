import { useState } from "react";
import { data, redirect, useFetcher, useSearchParams } from "react-router";
import {
  COMPANION_ID_LIST,
  COMPANIONS,
  type CompanionId,
} from "@shared";
import type { Route } from "./+types/onboarding.companion";
import { Button } from "~/components/ui";
import { buildSeoMeta } from "~/lib/seo";
import { appendSetCookies, saveOnboardingCompanion } from "~/lib/api.server";
import { requireOnboardingStepLoader } from "~/features/auth/authRoute.server";
import { COMPANION_ASSETS } from "~/features/onboarding/companionArt";
import { sanitizeReturnTo } from "~/features/onboarding/returnTo";

const TONE_BG: Record<(typeof COMPANIONS)[number]["tone"], string> = {
  tomato: "bg-tomato",
  paper: "bg-paper",
  ink: "bg-ink",
};

export function meta({ location }: Route.MetaArgs) {
  return buildSeoMeta({
    title: "Pick a companion — Begin",
    path: location.pathname,
    noIndex: true,
  });
}

export async function loader({ request }: Route.LoaderArgs) {
  return requireOnboardingStepLoader(request, "companion");
}

export async function action({ request }: Route.ActionArgs) {
  const formData = await request.formData();
  const rawCompanion = formData.get("companion");
  const returnTo = sanitizeReturnTo(
    formData.get("returnTo") ? String(formData.get("returnTo")) : null,
  );

  const companion =
    rawCompanion === null || rawCompanion === ""
      ? null
      : String(rawCompanion);

  if (
    companion !== null &&
    !(COMPANION_ID_LIST as readonly string[]).includes(companion)
  ) {
    return data(
      { success: false, message: "Invalid companion selected." },
      { status: 400 },
    );
  }

  const result = await saveOnboardingCompanion(
    request,
    companion as CompanionId | null,
  );
  const headers = appendSetCookies(new Headers(), result.setCookieHeaders);

  if (result.loggedOut) {
    return redirect("/login", { headers });
  }

  if (result.status === 200 && result.data.success) {
    return redirect(returnTo, { headers });
  }

  return data(result.data, { status: result.status, headers });
}

export default function OnboardingCompanionPage({
  loaderData,
}: Route.ComponentProps) {
  const { user } = loaderData;
  const [searchParams] = useSearchParams();
  const returnTo = sanitizeReturnTo(searchParams.get("returnTo"));
  const fetcher = useFetcher<{ success: boolean; message?: string }>();

  const [selected, setSelected] = useState<CompanionId>(
    user.profile?.companion ?? "sana",
  );
  const isSubmitting = fetcher.state !== "idle";

  const activeCompanion =
    COMPANIONS.find((c) => c.id === selected) ?? COMPANIONS[3];

  const handleKeep = () => {
    if (isSubmitting) return;
    fetcher.submit(
      { companion: activeCompanion.id, returnTo },
      { method: "post" },
    );
  };

  const handleNotNow = () => {
    if (isSubmitting) return;
    fetcher.submit({ companion: "", returnTo }, { method: "post" });
  };

  return (
    <div className="min-h-[100svh] bg-white text-ink px-5 sm:px-8 py-10 sm:py-14 flex flex-col justify-center">
      <div className="mx-auto w-full max-w-[1040px]">
        <div className="text-center max-w-[540px] mx-auto">
          <h1 className="type-section text-ink">Pick a companion</h1>
          <p className="mt-2.5 text-[14px] sm:text-[15px] text-secondary">
            They sit in your dock and tell you when a message or request
            arrives. Change anytime in Settings.
          </p>
        </div>

        <div
          className="mt-8 sm:mt-10 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5 sm:gap-4"
          role="radiogroup"
          aria-label="Choose a companion"
        >
          {COMPANIONS.map((companion) => {
            const isSelected = companion.id === activeCompanion.id;
            return (
              <button
                key={companion.id}
                type="button"
                role="radio"
                aria-checked={isSelected}
                disabled={isSubmitting}
                onClick={() => setSelected(companion.id)}
                className={[
                  "rounded-[14px] overflow-hidden text-left bg-white cursor-pointer",
                  "transition-[border-color,transform] duration-[200ms]",
                  isSelected
                    ? "border-2 border-ink"
                    : "border border-line hover:border-ink/50",
                ].join(" ")}
              >
                <div
                  className={[
                    "h-[108px] sm:h-[118px] flex items-end justify-center overflow-hidden pt-3",
                    TONE_BG[companion.tone],
                  ].join(" ")}
                >
                  <img
                    src={COMPANION_ASSETS[companion.id]}
                    alt=""
                    aria-hidden="true"
                    className="h-[96px] sm:h-[104px] w-auto object-contain translate-y-1.5"
                  />
                </div>

                <div className="px-3.5 py-2.5 flex items-center justify-between gap-2 bg-white">
                  <div>
                    <div className="text-[14px] font-semibold text-ink leading-tight">
                      {companion.name}
                    </div>
                    <div className="text-[12px] text-secondary mt-0.5">
                      {companion.trait}
                    </div>
                  </div>

                  {isSelected ? (
                    <span
                      aria-hidden="true"
                      className="w-5 h-5 rounded-full bg-ink text-white inline-flex items-center justify-center text-[11px] shrink-0"
                    >
                      ✓
                    </span>
                  ) : null}
                </div>
              </button>
            );
          })}
        </div>

        {fetcher.data && !fetcher.data.success && fetcher.data.message ? (
          <p
            role="alert"
            className="mt-5 mx-auto max-w-[440px] rounded-[8px] border border-tomato bg-paper px-3.5 py-2.5 text-[13px] font-medium text-ink text-center"
          >
            {fetcher.data.message}
          </p>
        ) : null}

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Button
            type="button"
            size="md"
            disabled={isSubmitting}
            onClick={handleKeep}
            className="bg-tomato text-ink border border-ink hover:opacity-90"
          >
            {isSubmitting ? "Saving..." : `Keep ${activeCompanion.name}`}
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="md"
            disabled={isSubmitting}
            onClick={handleNotNow}
            className="border-dashed border-ink"
          >
            Not now
          </Button>
        </div>
      </div>
    </div>
  );
}
