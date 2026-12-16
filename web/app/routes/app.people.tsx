import { useEffect, useState } from "react";
import {
  data,
  Link,
  Outlet,
  redirect,
  useFetcher,
  useLocation,
  useNavigate,
  useNavigation,
  useParams,
  useRevalidator,
  type ShouldRevalidateFunctionArgs,
} from "react-router";
import {
  PEOPLE_SEARCH_MAX_LENGTH,
  PEOPLE_TABS,
  type PublicPerson,
} from "@shared";
import type { Route } from "./+types/app.people";
import type { loader as moreLoader } from "./resources.people";
import { Button } from "~/components/ui";
import { buildSeoMeta } from "~/lib/seo";
import { listPeople } from "~/lib/api.server";
import { PersonRow } from "~/features/people/PersonRow";
import {
  emptyMessage,
  normalizeQuery,
  parsePeopleParams,
  PEOPLE_TAB_LABELS,
  peopleSearch,
} from "~/features/people/params";

const SEARCH_DEBOUNCE_MS = 300;

export function meta({ location }: Route.MetaArgs) {
  return buildSeoMeta({ title: "People — Begin", path: location.pathname, noIndex: true });
}

export async function loader({ request }: Route.LoaderArgs) {
  const { tab, q } = parsePeopleParams(new URL(request.url));
  const result = await listPeople(request, { tab, q });

  if (!result.ok && result.status === 401) throw redirect("/login");
  if (!result.ok && result.status === 403) throw redirect("/onboarding/role");

  return data({
    tab,
    q,
    people: result.ok ? result.data.people : [],
    nextCursor: result.ok ? result.data.nextCursor : null,
    error: result.ok ? null : result.message,
  });
}

/**
 * Following or saving someone doesn't change who is in the list, so keep the
 * list (and any extra pages already loaded) as it is.
 */
export function shouldRevalidate({ formMethod, formAction, defaultShouldRevalidate }: ShouldRevalidateFunctionArgs) {
  if (formMethod && formMethod !== "GET" && formAction?.startsWith("/app/people/")) return false;
  return defaultShouldRevalidate;
}

const dedupe = (people: PublicPerson[]) => {
  const seen = new Set<string>();
  return people.filter((p) => (seen.has(p.id) ? false : (seen.add(p.id), true)));
};

function SearchIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="1.8" />
      <path d="M20 20L16.5 16.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

/** Debounced search box that writes the query into the URL. */
function PeopleSearchBox({ tab, q }: { tab: (typeof PEOPLE_TABS)[number]; q: string }) {
  const navigate = useNavigate();
  const [value, setValue] = useState(q);

  // If the URL query changes from elsewhere (tab switch, back button), follow
  // it, unless it's just the normalized form of what is being typed.
  const [syncedQ, setSyncedQ] = useState(q);
  if (q !== syncedQ) {
    setSyncedQ(q);
    if (normalizeQuery(value) !== q) setValue(q);
  }

  useEffect(() => {
    const next = normalizeQuery(value);
    if (next === q) return;
    const timer = window.setTimeout(() => {
      navigate(`/app/people${peopleSearch({ tab, q: next })}`, { replace: true, preventScrollReset: true });
    }, SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [value, q, tab, navigate]);

  return (
    <label className="flex items-center gap-2.5 h-11 w-full lg:w-[350px] rounded-[10px] bg-paper px-4 text-secondary focus-within:outline-2 focus-within:outline-ink">
      <SearchIcon />
      <span className="sr-only">Search people by name or skill</span>
      <input
        type="search"
        value={value}
        maxLength={PEOPLE_SEARCH_MAX_LENGTH}
        onChange={(e) => setValue(e.target.value)}
        placeholder="Name or skill"
        className="w-full bg-transparent text-[15px] text-ink placeholder:text-secondary/70 focus:outline-none"
      />
    </label>
  );
}

function ListSkeleton() {
  return (
    <ul aria-hidden="true" className="animate-pulse">
      {[0, 1, 2, 3].map((i) => (
        <li key={i} className="flex items-center gap-4 px-4 py-5 border-b border-line">
          <span className="w-[52px] h-[52px] rounded-full bg-paper" />
          <span className="flex-1 space-y-2">
            <span className="block h-4 w-40 rounded bg-paper" />
            <span className="block h-3.5 w-56 rounded bg-paper" />
          </span>
        </li>
      ))}
    </ul>
  );
}

export default function PeopleLayout({ loaderData }: Route.ComponentProps) {
  const { tab, q, people, nextCursor, error } = loaderData;
  const { id: selectedId } = useParams();
  const location = useLocation();
  const navigation = useNavigation();
  const revalidator = useRevalidator();
  const search = peopleSearch({ tab, q });

  // ── Extra pages ("Show more") ──────────────────────────────────────────────
  // Reset whenever the first page changes (new tab, new search, refresh).
  const listKey = `${tab}|${q}|${people.map((p) => p.id).join(",")}|${nextCursor}`;
  const [more, setMore] = useState({ key: listKey, people: [] as PublicPerson[], cursor: nextCursor, error: null as string | null });
  if (more.key !== listKey) {
    setMore({ key: listKey, people: [], cursor: nextCursor, error: null });
  }

  const moreFetcher = useFetcher<typeof moreLoader>();
  const [handledMore, setHandledMore] = useState(moreFetcher.data);
  if (moreFetcher.state === "idle" && moreFetcher.data && moreFetcher.data !== handledMore) {
    setHandledMore(moreFetcher.data);
    const result = moreFetcher.data;
    // Ignore pages that belong to an older list.
    if (result.forCursor === more.cursor) {
      setMore(
        result.ok
          ? { ...more, people: [...more.people, ...result.people], cursor: result.nextCursor, error: null }
          : { ...more, error: result.message },
      );
    }
  }

  const loadMore = () => {
    if (!more.cursor) return;
    const params = new URLSearchParams({ tab, cursor: more.cursor });
    if (q) params.set("q", q);
    moreFetcher.load(`/resources/people?${params}`);
  };

  const allPeople = dedupe([...people, ...more.people]);

  // ── Loading states ─────────────────────────────────────────────────────────
  const pending = navigation.state === "loading" ? navigation.location : null;
  const listLoading =
    !!pending && pending.pathname.startsWith("/app/people") && pending.search !== location.search;
  const detailLoading =
    !!pending && pending.pathname.startsWith("/app/people/") && pending.pathname !== location.pathname;

  // On small screens a selected person replaces the list (with a back button).
  const listVisibility = selectedId ? "hidden lg:block" : "block";

  return (
    <div className="mx-auto max-w-[1200px] px-4 sm:px-8 py-6 sm:py-8">
      <div className={listVisibility}>
        <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1">
          <h1 className="font-display text-[32px] leading-[38px] sm:text-[36px] sm:leading-[42px] tracking-[-0.02em] text-ink">
            People
          </h1>
          <p className="text-[16px] text-secondary">Students on your campus</p>
        </div>

        <div className="mt-5 flex flex-col-reverse lg:flex-row lg:items-end lg:justify-between gap-4 border-b border-line">
          <nav aria-label="People filters" className="-mb-px flex gap-6 sm:gap-8 overflow-x-auto">
            {PEOPLE_TABS.map((t) => {
              const active = t === tab;
              return (
                <Link
                  key={t}
                  to={`/app/people${peopleSearch({ tab: t, q })}`}
                  preventScrollReset
                  aria-current={active ? "page" : undefined}
                  className={[
                    "shrink-0 pb-2.5 text-[16px] border-b-2 transition-colors duration-[200ms]",
                    active ? "border-ink text-ink font-semibold" : "border-transparent text-secondary hover:text-ink",
                  ].join(" ")}
                >
                  {PEOPLE_TAB_LABELS[t]}
                </Link>
              );
            })}
          </nav>
          <div className="lg:mb-2.5">
            <PeopleSearchBox tab={tab} q={q} />
          </div>
        </div>
      </div>

      <div className="mt-3 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,0.78fr)] lg:gap-14 lg:items-start">
        <section aria-label="People list" aria-busy={listLoading} className={listVisibility}>
          {error ? (
            <div role="alert" className="mt-6 rounded-[12px] border border-line p-6 text-center">
              <p className="text-[15px] text-ink">Couldn't load people. {error}</p>
              <Button variant="secondary" size="sm" className="mt-3" onClick={() => revalidator.revalidate()}>
                Try again
              </Button>
            </div>
          ) : listLoading && allPeople.length === 0 ? (
            <ListSkeleton />
          ) : allPeople.length === 0 ? (
            <p className="mt-10 text-center text-[16px] text-secondary">{emptyMessage(tab, q)}</p>
          ) : (
            <div className={listLoading ? "opacity-60 transition-opacity" : "transition-opacity"}>
              <ul>
                {allPeople.map((person) => (
                  <PersonRow
                    key={person.id}
                    person={person}
                    to={`/app/people/${person.id}${search}`}
                    selected={person.id === selectedId}
                  />
                ))}
              </ul>

              {more.error ? (
                <p role="alert" className="mt-4 text-center text-[14px] text-secondary">
                  Couldn't load more people.{" "}
                  <button type="button" onClick={loadMore} className="underline text-ink cursor-pointer">
                    Try again
                  </button>
                </p>
              ) : more.cursor ? (
                <div className="mt-4 flex justify-center">
                  <Button variant="secondary" size="sm" onClick={loadMore} disabled={moreFetcher.state !== "idle"}>
                    {moreFetcher.state !== "idle" ? "Loading..." : "Show more"}
                  </Button>
                </div>
              ) : null}
            </div>
          )}
        </section>

        <div
          aria-busy={detailLoading}
          className={[
            selectedId ? "block" : "hidden lg:block",
            // Ends above the floating dock even before the page is scrolled
            // (it starts ~14.5rem down); scrolls inside
            // when the profile is taller, so its buttons are always reachable.
            "lg:sticky lg:top-24 lg:max-h-[calc(100svh-14.5rem-6.5rem)] lg:overflow-y-auto lg:overscroll-contain lg:rounded-[20px] transition-opacity",
            detailLoading ? "opacity-60" : "",
          ].join(" ")}
        >
          <Outlet />
        </div>
      </div>
    </div>
  );
}
