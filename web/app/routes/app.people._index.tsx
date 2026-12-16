import { useEffect } from "react";
import { useLocation, useNavigate, useRouteLoaderData } from "react-router";
import type { loader as peopleLoader } from "./app.people";

const DESKTOP_QUERY = "(min-width: 1024px)";

/**
 * /app/people with nobody selected. On desktop, open the first person so the
 * detail panel isn't empty. On mobile, the list is the whole view.
 */
export default function PeopleIndex() {
  const data = useRouteLoaderData<typeof peopleLoader>("routes/app.people");
  const firstId = data?.people[0]?.id;
  const navigate = useNavigate();
  const { search } = useLocation();

  useEffect(() => {
    if (!firstId || !window.matchMedia(DESKTOP_QUERY).matches) return;
    navigate(`/app/people/${firstId}${search}`, { replace: true, preventScrollReset: true });
  }, [firstId, search, navigate]);

  return null;
}
