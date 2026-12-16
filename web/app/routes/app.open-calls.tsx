import type { Route } from "./+types/app.open-calls";
import { buildSeoMeta } from "~/lib/seo";

export function meta({ location }: Route.MetaArgs) {
  return buildSeoMeta({
    title: "Open calls — Begin",
    path: location.pathname,
    noIndex: true,
  });
}

export default function AppOpenCallsPage() {
  return (
    <div className="mx-auto max-w-[1200px] px-5 sm:px-8 py-8 sm:py-10">
      <h1 className="type-section text-[30px] leading-[36px] text-ink">
        Open calls
      </h1>
      <p className="mt-2 text-[15px] text-secondary">
        Roles teams are looking to fill will appear here.
      </p>
    </div>
  );
}
