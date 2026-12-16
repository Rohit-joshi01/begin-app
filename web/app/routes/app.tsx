import { useEffect, useRef, useState } from "react";
import { Form, Link, Outlet, useLocation } from "react-router";
import type { Route } from "./+types/app";
import markUrl from "~/assets/logo/mark.svg";
import avatarFaceUrl from "~/assets/logo/avatar.svg";
import { requireOnboardedAppLoader } from "~/features/auth/authRoute.server";
import { COMPANION_ASSETS } from "~/features/onboarding/companionArt";
import { DOCK_ITEMS, DockIcon } from "~/features/app-shell/dock";
import { getInitials } from "~/features/app-shell/initials";

export async function loader({ request }: Route.LoaderArgs) {
  return requireOnboardedAppLoader(request);
}

export default function AppShellLayout({ loaderData }: Route.ComponentProps) {
  const { user } = loaderData;
  const location = useLocation();
  // The menu is open only on the page where it was opened, so navigating
  // anywhere closes it without an effect.
  const [menuOpenPath, setMenuOpenPath] = useState<string | null>(null);
  const menuOpen = menuOpenPath === location.pathname;
  const setMenuOpen = (open: boolean) =>
    setMenuOpenPath(open ? location.pathname : null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const displayName = user.profile?.fullName || user.email;
  const initials = getInitials(user.profile?.fullName || "", user.email);
  const companionId = user.profile?.companion ?? null;
  const companionSrc = companionId
    ? COMPANION_ASSETS[companionId]
    : avatarFaceUrl;
  const returnToQuery = encodeURIComponent(location.pathname);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpenPath(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpenPath(null);
    };
    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  return (
    <div className="min-h-[100svh] bg-white text-ink flex flex-col">
      {/* Top bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-line">
        <div className="mx-auto max-w-[1200px] px-4 sm:px-8 h-16 flex items-center justify-between gap-3">
          <Link
            to="/app"
            className="inline-flex items-center gap-2 shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink rounded-[6px]"
          >
            <img
              src={markUrl}
              alt=""
              aria-hidden="true"
              className="w-[20px] h-[23px] object-contain"
            />
            <span className="font-display font-semibold text-[21px] leading-none tracking-[-0.03em] text-ink">
              begin
            </span>
          </Link>

          {/* Visual-only search box */}
          <div className="hidden sm:flex items-center justify-between gap-3 h-10 w-full max-w-[360px] rounded-[10px] bg-paper px-3.5 text-[13px] text-secondary border border-transparent">
            <div className="flex items-center gap-2 truncate">
              <svg
                width="15"
                height="15"
                viewBox="0 0 24 24"
                fill="none"
                aria-hidden="true"
                className="shrink-0"
              >
                <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="1.8" />
                <path d="M20 20L16.5 16.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
              <span className="truncate">Search people, ventures and asks</span>
            </div>
            <span className="hidden md:inline-flex items-center px-1.5 py-0.5 rounded-[5px] bg-white border border-line text-[11px] font-medium text-secondary shrink-0">
              Ctrl K
            </span>
          </div>

          {/* User name + initials avatar + dropdown menu */}
          <div ref={menuRef} className="relative flex items-center gap-2.5 shrink-0">
            <span className="hidden md:inline text-[14px] font-medium text-ink max-w-[180px] truncate">
              {displayName}
            </span>
            <button
              type="button"
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              aria-label="Account menu"
              onClick={() => setMenuOpen(!menuOpen)}
              className="w-9 h-9 rounded-full bg-ink text-white text-[12px] font-semibold inline-flex items-center justify-center cursor-pointer hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
              {initials}
            </button>

            {menuOpen ? (
              <div
                role="menu"
                className="absolute right-0 top-12 w-52 rounded-[12px] border border-line bg-white p-1.5 shadow-[0_8px_24px_rgba(20,20,20,0.1)]"
              >
                <div className="px-3 py-2 border-b border-line mb-1">
                  <div className="text-[13px] font-semibold text-ink truncate">
                    {displayName}
                  </div>
                  <div className="text-[12px] text-secondary truncate">
                    {user.email}
                  </div>
                </div>

                <Link
                  role="menuitem"
                  to="/app/profile"
                  className="block px-3 py-2 rounded-[8px] text-[13px] font-medium text-ink hover:bg-paper"
                >
                  Your profile
                </Link>

                <Link
                  role="menuitem"
                  to={`/onboarding/companion?returnTo=${returnToQuery}`}
                  className="block px-3 py-2 rounded-[8px] text-[13px] font-medium text-ink hover:bg-paper"
                >
                  Change companion
                </Link>

                <Form method="post" action="/logout">
                  <button
                    type="submit"
                    role="menuitem"
                    className="w-full text-left px-3 py-2 rounded-[8px] text-[13px] font-medium text-ink hover:bg-paper cursor-pointer"
                  >
                    Log out
                  </button>
                </Form>
              </div>
            ) : null}
          </div>
        </div>
      </header>

      {/* Main page content with bottom padding so dock never covers content */}
      <main className="flex-1 pb-28">
        <Outlet context={{ user }} />
      </main>

      {/* Floating bottom dock */}
      <nav
        aria-label="App navigation"
        className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 max-w-[calc(100vw-20px)]"
      >
        <div className="flex items-center gap-1 rounded-full bg-ink p-1.5 shadow-[0_10px_30px_rgba(20,20,20,0.22)] overflow-x-auto">
          {DOCK_ITEMS.map((item) => {
            const isActive =
              item.to === "/app"
                ? location.pathname === "/app"
                : location.pathname.startsWith(item.to);

            return (
              <Link
                key={item.id}
                to={item.to}
                aria-label={item.label}
                aria-current={isActive ? "page" : undefined}
                className={[
                  "inline-flex items-center justify-center rounded-full transition-colors duration-[200ms] shrink-0",
                  isActive
                    ? "bg-white text-ink px-3.5 h-9 gap-2 text-[13px] font-medium"
                    : "text-white/80 hover:text-white hover:bg-white/10 w-9 h-9",
                ].join(" ")}
              >
                <DockIcon id={item.id} />
                {isActive ? <span>{item.label}</span> : null}
              </Link>
            );
          })}

          <Link
            to={`/onboarding/companion?returnTo=${returnToQuery}`}
            aria-label={
              companionId ? `Companion: ${companionId}` : "Pick a companion"
            }
            className="ml-0.5 w-9 h-9 rounded-full bg-white border border-white/20 overflow-hidden inline-flex items-end justify-center shrink-0 hover:opacity-95"
          >
            <img
              src={companionSrc}
              alt=""
              aria-hidden="true"
              className="h-8 w-auto object-contain translate-y-0.5"
            />
          </Link>
        </div>
      </nav>
    </div>
  );
}
