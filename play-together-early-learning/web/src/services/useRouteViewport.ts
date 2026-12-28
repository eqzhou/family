import { useLayoutEffect } from "react";
import {
  applyViewportChrome,
  LIGHT_THEME_COLOR,
  resolveViewportChrome,
  viewportScrollKey,
} from "./routeViewport";
import type { ActiveRoute } from "./viewHistory";

export function useRouteViewport(authenticated: boolean, route: ActiveRoute): void {
  const scrollKey = viewportScrollKey(authenticated, route);
  const chrome = resolveViewportChrome(authenticated, route);

  useLayoutEffect(() => {
    if (!("scrollRestoration" in window.history)) return;
    const previous = window.history.scrollRestoration;
    window.history.scrollRestoration = "manual";
    return () => { window.history.scrollRestoration = previous; };
  }, []);

  useLayoutEffect(() => {
    if (typeof window !== "undefined" && typeof window.scrollTo === "function") {
      window.scrollTo(0, 0);
    }
  }, [scrollKey]);

  useLayoutEffect(() => {
    if (typeof document === "undefined") return;
    applyViewportChrome(document, chrome);
    return () => {
      applyViewportChrome(document, { theme: "paper", themeColor: LIGHT_THEME_COLOR });
    };
  }, [chrome.theme, chrome.themeColor]);
}
