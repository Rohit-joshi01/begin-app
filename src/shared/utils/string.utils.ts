/**
 * String utility helpers.
 */

export function sanitizeEmail(email?: string | null): string {
  return (email || "").toLowerCase().trim();
}
