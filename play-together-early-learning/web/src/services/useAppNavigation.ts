import { useCallback, useEffect, useRef, useState } from "react";
import { stopSpeaking } from "../speech/speechBridge";
import type { ChildProfile } from "../types/api";
import { stripInviteFromUrl } from "./inviteLink";
import { type ActiveRoute, historyDepth, parseViewHistoryRoute, toViewHistoryState } from "./viewHistory";

export function useAppNavigation(userId: string, children: ChildProfile[]) {
  const [route, setRoute] = useState<ActiveRoute>({ kind: "home" });
  const childrenRef = useRef(children);
  childrenRef.current = children;

  useEffect(() => {
    stopSpeaking();
    setRoute({ kind: "home" });
    const targetUrl = userId ? stripInviteFromUrl(window.location.href) : window.location.href;
    window.history.replaceState(toViewHistoryState({ kind: "home" }, userId), "", targetUrl);
    const onPop = (event: PopStateEvent) => {
      stopSpeaking();
      const next = parseViewHistoryRoute(event.state, userId, childrenRef.current) ?? { kind: "home" };
      setRoute(next);
      if (next.kind === "home") {
        window.history.replaceState(toViewHistoryState(next, userId), "", window.location.href);
      }
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [userId]);

  const navigateTo = useCallback((next: ActiveRoute, back = false) => {
    stopSpeaking();
    const depth = historyDepth(window.history.state, userId);
    if (back && depth > 0) {
      window.history.back();
      return;
    }
    const state = toViewHistoryState(next, userId, back ? 0 : depth + 1);
    if (back) window.history.replaceState(state, "", window.location.href);
    else window.history.pushState(state, "", window.location.href);
    setRoute(next);
  }, [userId]);

  return { route, navigateTo };
}
