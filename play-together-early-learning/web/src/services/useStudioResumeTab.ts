import { useCallback, useEffect, useRef, useState } from "react";
import type { StudioChoice } from "../data/studioCatalog";
import type { ResumeCursor } from "../types/api";
import { apiClient } from "./apiClient";
import { readCursorString } from "./resumeUi";

interface UseStudioResumeTabOptions<T extends string> {
  childId: string;
  studio: StudioChoice;
  titleZh: string;
  validTabs: readonly T[];
  defaultTab: T;
  initialCursor?: ResumeCursor;
  cursorKey?: string;
  formatSubtitle: (tab: T) => string;
}

export function useStudioResumeTab<T extends string>({
  childId,
  studio,
  titleZh,
  validTabs,
  defaultTab,
  initialCursor,
  cursorKey = "tab",
  formatSubtitle,
}: UseStudioResumeTabOptions<T>): [T, (next: T) => void] {
  const initialFromCursor = readCursorString(initialCursor, cursorKey);
  const hasValidInitial = validTabs.includes(initialFromCursor as T);

  const [activeTab, setActiveTabState] = useState<T>(() =>
    hasValidInitial ? (initialFromCursor as T) : defaultTab,
  );
  const [hydrated, setHydrated] = useState<boolean>(hasValidInitial);
  const userPickedRef = useRef<boolean>(hasValidInitial);
  const formatSubtitleRef = useRef(formatSubtitle);
  formatSubtitleRef.current = formatSubtitle;
  const validTabsRef = useRef(validTabs);
  validTabsRef.current = validTabs;

  useEffect(() => {
    if (hasValidInitial) {
      setHydrated(true);
      return;
    }
    let cancelled = false;
    userPickedRef.current = false;
    setHydrated(false);
    void apiClient
      .getChildResume(childId)
      .then((bundle) => {
        if (cancelled || userPickedRef.current) return;
        const saved = readCursorString(bundle.by_studio[studio]?.cursor, cursorKey);
        if (validTabsRef.current.includes(saved as T)) {
          setActiveTabState(saved as T);
        }
        setHydrated(true);
      })
      .catch(() => {
        if (!cancelled) console.warn("未能读取上次进度，手动选择前保留原记录。");
      });
    return () => {
      cancelled = true;
    };
  }, [childId, studio, cursorKey, hasValidInitial]);

  const setActiveTab = useCallback((next: T) => {
    userPickedRef.current = true;
    setHydrated(true);
    setActiveTabState(next);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    apiClient.upsertChildResumeSafe(childId, studio, {
      titleZh,
      subtitleZh: formatSubtitleRef.current(activeTab),
      cursor: { [cursorKey]: activeTab },
    });
  }, [childId, studio, titleZh, cursorKey, activeTab, hydrated]);

  return [activeTab, setActiveTab];
}
