import type { ActiveRoute } from "./viewHistory.ts";
import { routeIdentityKey } from "./viewHistory.ts";

export const LIGHT_THEME_COLOR = "#FAF5EB";
export const BEDTIME_THEME_COLOR = "#141724";

export interface ViewportChrome {
  theme: "paper" | "bedtime";
  themeColor: string;
}

export function resolveViewportChrome(authenticated: boolean, route: ActiveRoute): ViewportChrome {
  if (authenticated && route.kind === "studio" && route.studio === "bedtime_nest") {
    return { theme: "bedtime", themeColor: BEDTIME_THEME_COLOR };
  }
  return { theme: "paper", themeColor: LIGHT_THEME_COLOR };
}

export function viewportScrollKey(authenticated: boolean, route: ActiveRoute): string {
  return authenticated ? `auth:${routeIdentityKey(route)}` : "guest";
}

interface ViewportDocumentLike {
  documentElement: { dataset: Record<string, string | undefined> };
  body?: { style: { backgroundColor: string } } | null;
  querySelector(selector: string): { setAttribute(name: string, value: string): void } | null;
}

export function applyViewportChrome(doc: ViewportDocumentLike, chrome: ViewportChrome): void {
  if (chrome.theme === "bedtime") {
    doc.documentElement.dataset.theme = "bedtime";
  } else {
    delete doc.documentElement.dataset.theme;
  }
  if (doc.body) {
    doc.body.style.backgroundColor = chrome.themeColor;
  }
  const meta = doc.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute("content", chrome.themeColor);
  }
}
