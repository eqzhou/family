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

/** Returns a cleaned relative URL with `invite` removed while preserving other params/hash. */
export function stripInviteFromUrl(href: string): string {
  const parsed = new URL(href, "http://localhost");
  if (!parsed.searchParams.has("invite")) return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  parsed.searchParams.delete("invite");
  const query = parsed.searchParams.toString();
  return `${parsed.pathname}${query ? `?${query}` : ""}${parsed.hash}`;
}

/** Removes the invite query while preserving the current SPA history state. */
export function stripInviteQueryParam(): void {
  if (typeof window === "undefined") return;
  const current = window.history.state;
  const preserved: Record<string, unknown> =
    current && typeof current === "object" ? (current as Record<string, unknown>) : {};
  window.history.replaceState(preserved, "", window.location.pathname);
}
