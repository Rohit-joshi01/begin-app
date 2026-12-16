import type { Route } from "./+types/app.requests";
import { buildSeoMeta } from "~/lib/seo";

export function meta({ location }: Route.MetaArgs) {
  return buildSeoMeta({
    title: "Requests — Begin",
    path: location.pathname,
    noIndex: true,
  });
}

export default function AppRequestsPage() {
  return (
    <div className="mx-auto max-w-[1200px] px-5 sm:px-8 py-8 sm:py-10">
      <h1 className="type-section text-[30px] leading-[36px] text-ink">
        Requests
      </h1>
      <p className="mt-2 text-[15px] text-secondary">
        Incoming and sent collaboration requests will appear here.
      </p>
    </div>
  );
}
