import { data } from "react-router";
import type { Route } from "./+types/resources.people";
import { listPeople } from "~/lib/api.server";
import { parsePeopleParams } from "~/features/people/params";

/** Next page of the People list, for the "Show more" button. */
export async function loader({ request }: Route.LoaderArgs) {
  const url = new URL(request.url);
  const { tab, q } = parsePeopleParams(url);
  const cursor = url.searchParams.get("cursor") || "";
  if (!cursor) {
    return data({ ok: false as const, forCursor: cursor, message: "Missing cursor." }, { status: 400 });
  }

  const result = await listPeople(request, { tab, q, cursor });
  if (!result.ok) {
    return data({ ok: false as const, forCursor: cursor, message: result.message }, { status: result.status });
  }
  return data({
    ok: true as const,
    forCursor: cursor,
    people: result.data.people,
    nextCursor: result.data.nextCursor,
  });
}
