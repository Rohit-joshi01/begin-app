import colleges from "../../../shared/colleges.json" with { type: "json" };

/**
 * City and skills in the form the People page compares them.
 * Case and spacing never matter; spelling does.
 */

const COLLEGE_CITY = new Map((colleges as { name: string; city: string }[]).map((c) => [c.name, c.city]));

export function normalizeKey(value: unknown): string {
  return String(value ?? "").trim().replace(/\s+/g, " ").toLowerCase();
}

/** The person's own city, or their college's city when they left it blank. */
export function effectiveCity(p: { city?: string | null; college?: string | null }): string {
  return (p.city ?? "").trim() || COLLEGE_CITY.get(p.college ?? "") || "";
}

/** Skills as the person wrote them (first spelling wins), from either field. */
export function effectiveSkills(p: { skills?: string[] | null; joinerDetails?: { skills?: string[] | null } | null }): string[] {
  const source = p.skills?.length ? p.skills : (p.joinerDetails?.skills ?? []);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of source) {
    const display = String(raw ?? "").trim().replace(/\s+/g, " ");
    const key = display.toLowerCase();
    if (key && !seen.has(key)) {
      seen.add(key);
      out.push(display);
    }
  }
  return out;
}
