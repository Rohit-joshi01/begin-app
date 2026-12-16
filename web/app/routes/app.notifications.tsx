import type { Route } from "./+types/app.notifications";
import { buildSeoMeta } from "~/lib/seo";

export function meta({ location }: Route.MetaArgs) {
  return buildSeoMeta({
    title: "Notifications — Begin",
    path: location.pathname,
    noIndex: true,
  });
}

export default function AppNotificationsPage() {
  return (
    <div className="mx-auto max-w-[1200px] px-5 sm:px-8 py-8 sm:py-10">
      <h1 className="type-section text-[30px] leading-[36px] text-ink">
        Notifications
      </h1>
      <p className="mt-2 text-[15px] text-secondary">
        Updates from your campus and teams will appear here.
      </p>
    </div>
  );
}
