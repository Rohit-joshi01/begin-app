import type { AuthUser } from "@shared";
import { useOutletContext } from "react-router";
import type { Route } from "./+types/app._index";
import { buildSeoMeta } from "~/lib/seo";

export function meta({ location }: Route.MetaArgs) {
  return buildSeoMeta({
    title: "Today — Begin",
    path: location.pathname,
    noIndex: true,
  });
}

export default function AppTodayPage() {
  const { user } = useOutletContext<{ user: AuthUser }>();
  const firstName =
    user.profile?.fullName?.trim().split(/\s+/)[0] || user.email;

  return (
    <div className="mx-auto max-w-[1200px] px-5 sm:px-8 py-8 sm:py-10">
      <h1 className="type-section text-[30px] leading-[36px] sm:text-[36px] sm:leading-[42px] text-ink">
        Good to see you, {firstName}
      </h1>
      <p className="mt-2 text-[15px] text-secondary">
        {user.profile?.college}
        {user.profile?.city ? `, ${user.profile.city}` : ""}
      </p>

      <div className="mt-8 rounded-[16px] border border-line bg-paper p-6 max-w-[560px]">
        <h2 className="text-[16px] font-semibold text-ink">
          Today feed is coming next
        </h2>
        <p className="mt-1.5 text-[14px] text-secondary leading-relaxed">
          Your profile and app shell are ready. Use the dock below to explore
          each section placeholder.
        </p>
      </div>
    </div>
  );
}
