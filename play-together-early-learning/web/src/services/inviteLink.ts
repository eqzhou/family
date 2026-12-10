/**
 * Pure helpers for the `?invite=<code>` deep link convention.
 * Kept side-effect free except `stripInviteQueryParam`, so the parsing and
 * URL building logic can be unit tested without a DOM.
 */

export function readInviteCodeFromSearch(search: string): string {
  const raw = new URLSearchParams(search).get("invite");
  return raw ? raw.trim().toUpperCase() : "";
}

export function buildInviteUrl(origin: string, code: string): string {
  return `${origin.replace(/\/$/, "")}/?invite=${encodeURIComponent(code)}`;
}

/** Removes the invite query while preserving the current SPA history state. */
export function stripInviteQueryParam(): void {
  if (typeof window === "undefined") return;
  const current = window.history.state;
  const preserved: Record<string, unknown> =
    current && typeof current === "object" ? (current as Record<string, unknown>) : {};
  window.history.replaceState(preserved, "", window.location.pathname);
}
