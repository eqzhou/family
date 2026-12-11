import { useCallback, useEffect, useRef, useState } from "react";
import type { ChildStarSummary, ClientAwardSource } from "../types/api";
import { apiClient } from "./apiClient";

export function useChildStars(childId: string, initialSummary?: ChildStarSummary | null) {
  const [sessionStars, setSessionStars] = useState(0);
  const [availableStars, setAvailableStars] = useState(initialSummary?.available_stars ?? 0);
  const [totalEarned, setTotalEarned] = useState(initialSummary?.total_earned ?? 0);
  const [todayEarned, setTodayEarned] = useState(initialSummary?.today_earned ?? 0);
  const [burstKey, setBurstKey] = useState(0);
  const [cappedNote, setCappedNote] = useState("");
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    setSessionStars(0);
    setCappedNote("");
    if (initialSummary && initialSummary.child_id === childId) {
      setAvailableStars(initialSummary.available_stars);
      setTotalEarned(initialSummary.total_earned);
      setTodayEarned(initialSummary.today_earned);
    }
    let cancelled = false;
    void apiClient
      .getChildStars(childId, 5)
      .then((res) => {
        if (cancelled || !mountedRef.current) return;
        setAvailableStars(res.summary.available_stars);
        setTotalEarned(res.summary.total_earned);
        setTodayEarned(res.summary.today_earned);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [childId, initialSummary?.child_id]);

  const recordClientStar = useCallback(
    (source: ClientAwardSource, reasonZh: string, delta = 1, sourceKey?: string) => {
      setSessionStars((s) => s + delta);
      setAvailableStars((s) => s + delta);
      setTotalEarned((s) => s + delta);
      setTodayEarned((s) => s + delta);
      setBurstKey((k) => k + 1);
      void apiClient
        .awardChildStarSafe(childId, { source, delta, reasonZh, sourceKey })
        .then((res) => {
          if (!res || !mountedRef.current) return;
          const shortfall = delta - res.delta_applied;
          if (shortfall > 0) {
            setSessionStars((s) => Math.max(0, s - shortfall));
          }
          setAvailableStars(res.summary.available_stars);
          setTotalEarned(res.summary.total_earned);
          setTodayEarned(res.summary.today_earned);
          if (res.capped && !res.awarded) {
            setCappedNote("今天这一项小星星攒满啦，继续玩超棒，也可以去别的工坊集星！");
          }
        });
    },
    [childId],
  );

  const applyServerEarned = useCallback((deltaEarned: number) => {
    if (deltaEarned <= 0) return;
    setSessionStars((s) => s + deltaEarned);
    setAvailableStars((s) => s + deltaEarned);
    setTotalEarned((s) => s + deltaEarned);
    setTodayEarned((s) => s + deltaEarned);
    setBurstKey((k) => k + 1);
  }, []);

  return {
    sessionStars,
    availableStars,
    totalEarned,
    todayEarned,
    burstKey,
    cappedNote,
    recordClientStar,
    applyServerEarned,
  };
}
