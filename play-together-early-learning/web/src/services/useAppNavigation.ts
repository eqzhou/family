import { useCallback, useEffect, useRef, useState } from "react";
import { stopSpeaking } from "../speech/speechBridge";
import type { ChildProfile } from "../types/api";
import { stripInviteFromUrl } from "./inviteLink";
import {
  type ActiveRoute,
  historyDepth,
  parseViewHistoryRoute,
  routeIdentityKey,
  toViewHistoryState,
} from "./viewHistory";

export function useAppNavigation(userId: string, children: ChildProfile[]) {
  const [route, setRoute] = useState<ActiveRoute>({ kind: "home" });
  const childrenRef = useRef(children);
  childrenRef.current = children;

  const stackRef = useRef<string[]>([]);

  useEffect(() => {
    stopSpeaking();
    stackRef.current = [routeIdentityKey({ kind: "home" })];
    setRoute({ kind: "home" });
    const targetUrl = userId ? stripInviteFromUrl(window.location.href) : window.location.href;
    window.history.replaceState(toViewHistoryState({ kind: "home" }, userId), "", targetUrl);
    const onPop = (event: PopStateEvent) => {
      stopSpeaking();
      const next = parseViewHistoryRoute(event.state, userId, childrenRef.current) ?? { kind: "home" };
      const depth = historyDepth(event.state, userId);
      stackRef.current = stackRef.current.slice(0, Math.max(1, depth + 1));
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
    const nextKey = routeIdentityKey(next);
    const prevKey = stackRef.current.length >= 2 ? stackRef.current[stackRef.current.length - 2] : null;
    if (back && depth > 0 && prevKey === nextKey) {
      window.history.back();
      return;
    }
    const state = toViewHistoryState(next, userId, back ? 0 : depth + 1);
    if (back) {
      stackRef.current = [nextKey];
      window.history.replaceState(state, "", window.location.href);
    } else {
      stackRef.current = [...stackRef.current.slice(0, depth + 1), nextKey];
      window.history.pushState(state, "", window.location.href);
    }
    setRoute(next);
  }, [userId]);

  return { route, navigateTo };
}
