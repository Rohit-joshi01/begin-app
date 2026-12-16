import type { Route } from "./+types/app.messages";
import { buildSeoMeta } from "~/lib/seo";

export function meta({ location }: Route.MetaArgs) {
  return buildSeoMeta({
    title: "Messages — Begin",
    path: location.pathname,
    noIndex: true,
  });
}

export default function AppMessagesPage() {
  return (
    <div className="mx-auto max-w-[1200px] px-5 sm:px-8 py-8 sm:py-10">
      <h1 className="type-section text-[30px] leading-[36px] text-ink">
        Messages
      </h1>
      <p className="mt-2 text-[15px] text-secondary">
        Conversations with teammates will appear here.
      </p>
    </div>
  );
}
