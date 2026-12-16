import { useState } from "react";
import { data, redirect, useFetcher, useOutletContext } from "react-router";
import { profileEditSchema, type AuthUser } from "@shared";
import type { Route } from "./+types/app.profile";
import { Button } from "~/components/ui";
import { buildSeoMeta } from "~/lib/seo";
import { updateMyProfile } from "~/lib/api.server";
import { PersonProfile } from "~/features/people/PersonProfile";
import { ProfileEditForm, type ProfileEditValues } from "~/features/profile/ProfileEditForm";

export function meta({ location }: Route.MetaArgs) {
  return buildSeoMeta({ title: "Your profile — Begin", path: location.pathname, noIndex: true });
}

export async function action({ request }: Route.ActionArgs) {
  const parsed = profileEditSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return data(
      { ok: false, message: parsed.error.issues[0]?.message || "Please check your profile." },
      { status: 400 },
    );
  }

  // Founder fields are only sent for founders, so switching to Builder keeps
  // them stored instead of wiping them.
  const { startupName, stage, ...rest } = parsed.data;
  const isFounder = rest.role === "FOUNDER" || rest.role === "BOTH";
  const result = await updateMyProfile(request, isFounder ? { ...rest, startupName, stage } : rest);

  if (!result.ok) {
    if (result.status === 401) throw redirect("/login");
    return data({ ok: false, message: result.message }, { status: result.status });
  }
  return { ok: true, message: "Profile saved." };
}

export default function MyProfilePage() {
  const { user } = useOutletContext<{ user: AuthUser }>();
  const profile = user.profile;
  const fetcher = useFetcher<typeof action>();
  const [editing, setEditing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // Leave edit mode once a save succeeds (the app loader then refetches /me).
  const [handled, setHandled] = useState(fetcher.data);
  if (fetcher.state === "idle" && fetcher.data && fetcher.data !== handled) {
    setHandled(fetcher.data);
    if (fetcher.data.ok) {
      setEditing(false);
      setNotice(fetcher.data.message);
    }
  }

  if (!profile) return null; // the app loader only lets onboarded users in

  const submit = (values: ProfileEditValues) => {
    setNotice(null);
    fetcher.submit(values as unknown as Record<string, string>, { method: "post", encType: "application/json" });
  };

  return (
    <div className="mx-auto max-w-[760px] px-4 sm:px-8 py-6 sm:py-8">
      <div className="flex flex-wrap items-baseline justify-between gap-3 mb-5">
        <div>
          <h1 className="font-display text-[32px] leading-[38px] tracking-[-0.02em] text-ink">Your profile</h1>
          <p className="mt-1 text-[15px] text-secondary">
            {editing ? "Changes show up for others right away." : "This is how other students see you."}
          </p>
        </div>
        {!editing ? (
          <Button variant="secondary" onClick={() => { setNotice(null); setEditing(true); }}>
            Edit profile
          </Button>
        ) : null}
      </div>

      {notice && !editing ? (
        <p role="status" className="mb-4 rounded-[8px] bg-paper px-3.5 py-2.5 text-[13px] font-medium text-ink">
          {notice}
        </p>
      ) : null}

      {editing ? (
        <ProfileEditForm
          profile={profile}
          submitting={fetcher.state !== "idle"}
          serverError={fetcher.data && !fetcher.data.ok ? fetcher.data.message : undefined}
          onSubmit={submit}
          onCancel={() => setEditing(false)}
        />
      ) : (
        <PersonProfile person={profile} headingLevel="h2" />
      )}
    </div>
  );
}
