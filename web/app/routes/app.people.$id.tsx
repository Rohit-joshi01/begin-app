import { data, isRouteErrorResponse, Link, redirect, useFetcher, useLocation } from "react-router";
import type { Route } from "./+types/app.people.$id";
import { Button } from "~/components/ui";
import { buildSeoMeta } from "~/lib/seo";
import { getPerson, setPersonRelation, type PersonRelation } from "~/lib/api.server";
import { PersonProfile } from "~/features/people/PersonProfile";

export function meta({ data: loaderData, location }: Route.MetaArgs) {
  const name = loaderData?.person.fullName;
  return buildSeoMeta({
    title: name ? `${name} — Begin` : "People — Begin",
    path: location.pathname,
    noIndex: true,
  });
}

export async function loader({ request, params }: Route.LoaderArgs) {
  const result = await getPerson(request, params.id);
  if (!result.ok) {
    if (result.status === 401) throw redirect("/login");
    throw data(result.message, { status: result.status });
  }
  return { person: result.data };
}

const INTENTS: Record<string, { relation: PersonRelation; on: boolean }> = {
  follow: { relation: "follow", on: true },
  unfollow: { relation: "follow", on: false },
  save: { relation: "save", on: true },
  unsave: { relation: "save", on: false },
};

export async function action({ request, params }: Route.ActionArgs) {
  const intent = INTENTS[String((await request.formData()).get("intent"))];
  if (!intent) return data({ ok: false, message: "Unknown action." }, { status: 400 });

  const result = await setPersonRelation(request, params.id, intent.relation, intent.on);
  if (!result.ok) {
    if (result.status === 401) throw redirect("/login");
    return data({ ok: false, message: result.message }, { status: result.status });
  }
  return { ok: true, message: "" };
}

function BackToList() {
  const { search } = useLocation();
  return (
    <Link
      to={`/app/people${search}`}
      className="lg:hidden mb-4 inline-flex items-center gap-1.5 text-[14px] font-medium text-secondary hover:text-ink"
    >
      <span aria-hidden="true">←</span> People
    </Link>
  );
}

/** Follow/Save toggle that shows the new state immediately while saving. */
function RelationButton({
  active,
  on,
  off,
  activeLabel,
  inactiveLabel,
  fetcherKey,
}: {
  active: boolean;
  on: string;
  off: string;
  activeLabel: string;
  inactiveLabel: string;
  fetcherKey: string;
}) {
  const fetcher = useFetcher<typeof action>({ key: fetcherKey });
  const pendingIntent = fetcher.formData?.get("intent");
  const shown = pendingIntent ? pendingIntent === on : active;

  return (
    <fetcher.Form method="post">
      <input type="hidden" name="intent" value={shown ? off : on} />
      <Button
        type="submit"
        size="md"
        aria-pressed={shown}
        className={shown ? "bg-white text-ink border-ink hover:bg-white" : "bg-tomato text-ink border-tomato hover:opacity-90"}
      >
        {shown ? activeLabel : inactiveLabel}
      </Button>
      {fetcher.state === "idle" && fetcher.data && !fetcher.data.ok ? (
        <p role="alert" className="mt-1.5 text-[12px] text-secondary">{fetcher.data.message}</p>
      ) : null}
    </fetcher.Form>
  );
}

export default function PersonDetail({ loaderData }: Route.ComponentProps) {
  const { person } = loaderData;

  return (
    <div>
      <BackToList />
      <PersonProfile
        person={person}
        fit={person.fit}
        actions={
          <>
            {/* Requests arrive in the next step. Until then this is disabled. */}
            <span className="relative group inline-flex" tabIndex={0} aria-describedby={`req-tip-${person.id}`}>
              <Button size="md" disabled className="bg-tomato text-ink border-tomato">
                Send a request
              </Button>
              <span
                id={`req-tip-${person.id}`}
                role="tooltip"
                className="pointer-events-none absolute bottom-full left-0 mb-2 w-max max-w-[220px] rounded-[8px] bg-ink px-3 py-2 text-[12px] text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus:opacity-100"
              >
                Requests are coming soon.
              </span>
            </span>
            <RelationButton
              fetcherKey={`follow-${person.id}`}
              active={person.isFollowing}
              on="follow"
              off="unfollow"
              activeLabel="Following"
              inactiveLabel="Follow"
            />
            <RelationButton
              fetcherKey={`save-${person.id}`}
              active={person.isSaved}
              on="save"
              off="unsave"
              activeLabel="Saved"
              inactiveLabel="Save"
            />
          </>
        }
      />
    </div>
  );
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  const notFound = isRouteErrorResponse(error) && error.status === 404;
  return (
    <div>
      <BackToList />
      <div role="alert" className="rounded-[20px] bg-paper p-8 text-center">
        <p className="text-[16px] text-ink">
          {notFound ? "This person isn't available." : "Couldn't load this profile."}
        </p>
        {!notFound ? (
          <p className="mt-1 text-[14px] text-secondary">Check your connection and try again.</p>
        ) : null}
      </div>
    </div>
  );
}
