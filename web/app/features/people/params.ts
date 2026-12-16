import {
  PEOPLE_SEARCH_MAX_LENGTH,
  peopleTabSchema,
  type PeopleTab,
} from "@shared";

export const PEOPLE_TAB_LABELS: Record<PeopleTab, string> = {
  campus: "My campus",
  nearby: "Nearby",
  city: "My city",
  explore: "Explore",
};

/** Trim, collapse inner spaces, and cap like the backend does. */
export function normalizeQuery(raw: string | null | undefined): string {
  return (raw ?? "").trim().replace(/\s+/g, " ").slice(0, PEOPLE_SEARCH_MAX_LENGTH);
}

export function parsePeopleParams(url: URL): { tab: PeopleTab; q: string } {
  const parsed = peopleTabSchema.safeParse(url.searchParams.get("tab"));
  return {
    tab: parsed.success ? parsed.data : "campus",
    q: normalizeQuery(url.searchParams.get("q")),
  };
}

/** "?tab=nearby&q=figma" — the default tab and an empty query are left out. */
export function peopleSearch({ tab, q }: { tab: PeopleTab; q: string }): string {
  const params = new URLSearchParams();
  if (tab !== "campus") params.set("tab", tab);
  if (q) params.set("q", q);
  const value = params.toString();
  return value ? `?${value}` : "";
}

export function emptyMessage(tab: PeopleTab, q: string): string {
  if (q) return `No one matches “${q}” here.`;
  if (tab === "nearby") return "No other campuses in your city yet";
  return "No one here yet";
}

/** "https://www.sana.dev/fest" -> "sana.dev"; null for anything unusable. */
export function linkDomain(link: string): string | null {
  if (!link) return null;
  try {
    const url = new URL(link);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}

export function personInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

/** Comma-joined non-empty parts: "Final year, Management, IIT Delhi". */
export const joinParts = (...parts: Array<string | null | undefined>) =>
  parts.filter((p) => p && p.trim()).join(", ");
