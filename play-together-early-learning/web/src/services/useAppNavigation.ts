import { useCallback, useEffect, useRef, useState } from "react";
import { stopSpeaking } from "../speech/speechBridge";
import type { ChildProfile } from "../types/api";
import { stripInviteFromUrl } from "./inviteLink";
import {
  type ActiveRoute,
  appBackDistance,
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
      // Native back keeps the forward branch. Only a new push discards it.
      const key = routeIdentityKey(next);
      if (depth >= stackRef.current.length || stackRef.current[depth] !== key) {
        // A removed child or hidden studio may resolve to a different screen.
        const safeDepth = depth < stackRef.current.length ? depth : 0;
        if (!safeDepth) stackRef.current = [key];
        else stackRef.current[safeDepth] = key;
        window.history.replaceState(toViewHistoryState(next, userId, safeDepth), "", window.location.href);
      }
      setRoute(next);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [userId]);

  const navigateTo = useCallback((next: ActiveRoute, back = false) => {
    stopSpeaking();
    const depth = historyDepth(window.history.state, userId);
    const nextKey = routeIdentityKey(next);
    const distance = back ? appBackDistance(stackRef.current, depth, nextKey) : 0;
    if (distance) {
      window.history.go(-distance);
      return;
    }
    const state = toViewHistoryState(next, userId, back ? depth : depth + 1);
    if (back) {
      stackRef.current[depth] = nextKey;
      window.history.replaceState(state, "", window.location.href);
    } else {
      stackRef.current = [...stackRef.current.slice(0, depth + 1), nextKey];
      window.history.pushState(state, "", window.location.href);
    }
    setRoute(next);
  }, [userId]);

  return { route, navigateTo };
}
