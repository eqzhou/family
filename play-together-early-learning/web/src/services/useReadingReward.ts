import { useEffect, useRef, useState } from "react";
import { apiClient } from "./apiClient";
import { formatLocalDateKey } from "./resumeUi";

type ReadBook = { id: string; title_zh: string };

// Only a completed narration or an explicit self-read action can call finish.
export function useReadingReward(
  childId: string,
  studio: "storybook" | "bedtime",
  onAwarded?: (delta: number) => void,
) {
  const [starToast, setStarToast] = useState("");
  const [finishedIds, setFinishedIds] = useState<string[]>([]);
  const credited = useRef(new Set<string>());
  const onAwardedRef = useRef(onAwarded);
  onAwardedRef.current = onAwarded;
  useEffect(() => {
    const keys = new Set<string>();
    credited.current = keys;
    setFinishedIds([]);
    setStarToast("");
    return () => { keys.clear(); };
  }, [childId, studio]);

  useEffect(() => {
    if (!starToast) return;
    const timer = window.setTimeout(() => setStarToast(""), 4200);
    return () => window.clearTimeout(timer);
  }, [starToast]);

  const finish = (book: ReadBook) => {
    const keys = credited.current;
    const sourceKey = `${studio}:read:${book.id}:${formatLocalDateKey()}`;
    if (keys.has(sourceKey)) return;
    keys.add(sourceKey);
    const bedtime = studio === "bedtime";
    void apiClient.awardChildStarSafe(childId, {
      source: bedtime ? "bedtime_read" : "storybook_read",
      delta: 2,
      reasonZh: `${bedtime ? "听完晚安故事" : "读完绘本"}《${book.title_zh}》`,
      sourceKey,
    }).then((res) => {
      if (!keys.has(sourceKey)) return;
      if (!res) {
        keys.delete(sourceKey);
        if (!bedtime) setStarToast("读完啦，星星暂时没同步。可以稍后再试。");
        return;
      }
      setFinishedIds((ids) => [...ids, book.id]);
      if (res.awarded) {
        onAwardedRef.current?.(res.delta_applied);
        setStarToast(`《${book.title_zh}》读完啦！星星罐 +${res.delta_applied} ⭐`);
      } else if (!bedtime) {
        setStarToast("读完啦，合上书休息一下吧。");
      }
    });
  };
  return { starToast, finish, finishedIds };
}
