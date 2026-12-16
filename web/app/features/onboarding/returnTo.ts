/** Only allow in-app paths: "/app" itself or anything under "/app/". */
export function sanitizeReturnTo(raw: string | null): string {
  if (!raw || (raw !== "/app" && !raw.startsWith("/app/"))) return "/app";
  return raw;
}
