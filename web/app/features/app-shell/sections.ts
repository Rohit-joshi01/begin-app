import { DOCK_ITEMS } from "./dock";

export type DockId = (typeof DOCK_ITEMS)[number]["id"];

function stripTrailingSlash(pathname: string): string {
  return pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
}

/** The dock item a path belongs to: /app/people/123 -> "people". */
export function activeDockId(pathname: string): DockId | null {
  const path = stripTrailingSlash(pathname);
  for (const item of DOCK_ITEMS) {
    if (item.to === "/app") {
      if (path === "/app") return item.id;
    } else if (path === item.to || path.startsWith(`${item.to}/`)) {
      return item.id;
    }
  }
  return null;
}

/**
 * The top-level section a path belongs to. Moving within a section
 * (People list -> a person) keeps the same key, so it is not animated as a
 * section change and its component state survives.
 */
export function sectionKey(pathname: string): string {
  const dockId = activeDockId(pathname);
  if (dockId) return dockId;
  return stripTrailingSlash(pathname).split("/").slice(0, 3).join("/");
}

/**
 * Which way content slides when moving between sections: 1 when the new
 * section sits to the right in the dock, -1 to the left, 0 (fade only) when
 * either section is not in the dock (e.g. Your profile).
 */
export function slideDirection(fromKey: string, toKey: string): -1 | 0 | 1 {
  const from = DOCK_ITEMS.findIndex((item) => item.id === fromKey);
  const to = DOCK_ITEMS.findIndex((item) => item.id === toKey);
  if (from === -1 || to === -1 || from === to) return 0;
  return to > from ? 1 : -1;
}
