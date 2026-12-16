import { z } from "zod";

export const PEOPLE_TABS = ["campus", "nearby", "city", "explore"] as const;
export type PeopleTab = (typeof PEOPLE_TABS)[number];

/** Same cap as the web search box (PEOPLE_SEARCH_MAX_LENGTH in shared/). */
export const MAX_QUERY_LENGTH = 50;

export const listPeopleQuerySchema = z.object({
  tab: z.enum(PEOPLE_TABS).default("campus"),
  q: z
    .string()
    .optional()
    .transform((val) => (val ?? "").trim().replace(/\s+/g, " ").toLowerCase())
    .pipe(z.string().max(MAX_QUERY_LENGTH, `Search must be ${MAX_QUERY_LENGTH} characters or fewer.`)),
  cursor: z.string().max(200).optional(),
});

export type ListPeopleQuery = z.infer<typeof listPeopleQuerySchema>;

export const personIdParamSchema = z.object({
  id: z.string().regex(/^[0-9a-fA-F]{24}$/, "Person not found."),
});
