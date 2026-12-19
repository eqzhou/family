import { useCallback, useEffect, useRef, useState } from "react";
import type { ChildStarSummary, ClientAwardSource } from "../types/api";
import { apiClient } from "./apiClient";
import { emptyBalance, reconcileBalance } from "./starBalance";

export function useChildStars(childId: string, initialSummary?: ChildStarSummary | null) {
  const initial = initialSummary?.child_id === childId ? initialSummary : emptyBalance;
  const [balance, setBalance] = useState(initial);
  const [sessionStars, setSessionStars] = useState(0);
  const [burstKey, setBurstKey] = useState(0);
  const [cappedNote, setCappedNote] = useState("");
  const generation = useRef(0);

  useEffect(() => {
    const token = ++generation.current;
    setSessionStars(0);
    setCappedNote("");
    setBalance(initial);
    void apiClient.getChildStars(childId, 5).then(({ summary }) => {
      if (token === generation.current && summary.child_id === childId) {
        setBalance((prev) => reconcileBalance(prev, summary));
      }
    }).catch(() => {
      if (token === generation.current) setCappedNote("星星罐暂时没同步，可以先玩。");
    });
    return () => { generation.current += 1; };
  }, [childId]);

  const celebrate = useCallback((delta: number) => {
    if (delta <= 0) return;
    setSessionStars((s) => s + delta);
    setBurstKey((k) => k + 1);
  }, []);

  const recordClientStar = useCallback(
    (source: ClientAwardSource, reasonZh: string, delta = 1, sourceKey?: string) => {
      const token = generation.current;
      void apiClient.awardChildStarSafe(childId, { source, delta, reasonZh, sourceKey })
        .then((res) => {
          if (token !== generation.current) return;
          if (!res || res.summary.child_id !== childId) {
            setCappedNote("星星暂时没同步，可以先玩。");
            return;
          }
          celebrate(res.delta_applied);
          setBalance((prev) => reconcileBalance(prev, res.summary));
          setCappedNote(res.capped ? "今天的星星收好啦，想休息就休息吧。" : "");
        });
    }, [childId, celebrate],
  );

  const applyServerEarned = useCallback((delta: number) => {
    if (delta <= 0) return;
    celebrate(delta);
    setBalance((prev) => ({
      ...prev,
      available_stars: prev.available_stars + delta,
      total_earned: prev.total_earned + delta,
      today_earned: prev.today_earned + delta,
    }));
  }, [celebrate]);

  const refreshStars = useCallback(async (celebrateDelta = 0) => {
    const token = generation.current;
    try {
      const { summary } = await apiClient.getChildStars(childId, 5);
      if (token !== generation.current || summary.child_id !== childId) return;
      setBalance((prev) => reconcileBalance(prev, summary));
      if (celebrateDelta > 0) celebrate(celebrateDelta);
    } catch {
      if (token === generation.current) setCappedNote("星星罐暂时没同步，可以先玩。");
    }
  }, [childId, celebrate]);

  return {
    sessionStars,
    availableStars: balance.available_stars,
    totalEarned: balance.total_earned,
    todayEarned: balance.today_earned,
    burstKey,
    cappedNote,
    recordClientStar,
    applyServerEarned,
    refreshStars,
  };
}
