import { useEffect, useRef, useState } from "react";
import { apiClient } from "./apiClient";
import { readCursorString } from "./resumeUi";
import type { ResumeCursor } from "../types/api";
import {
  VOCAB_CATEGORIES,
  VOCAB_STAGES,
  type VocabStageFilter,
} from "./vocabWallFilter";

export function useVocabWallResume(
  childId: string,
  initialCursor: ResumeCursor | undefined,
  onBeforeFilterChange: () => void,
) {
  const hasInitialFilter = Boolean(
    readCursorString(initialCursor, "category") || readCursorString(initialCursor, "sub_mode"),
  );
  const [activeCat, setActiveCatState] = useState<string>(() => {
    const raw = readCursorString(initialCursor, "category");
    return VOCAB_CATEGORIES.some((c) => c.id === raw) ? raw : "all";
  });
  const [activeStage, setActiveStageState] = useState<VocabStageFilter>(() => {
    const raw = readCursorString(initialCursor, "sub_mode");
    return VOCAB_STAGES.includes(raw as VocabStageFilter) ? (raw as VocabStageFilter) : "ALL";
  });
  const [resumeHydrated, setResumeHydrated] = useState(hasInitialFilter);
  const userFilteredRef = useRef(hasInitialFilter);

  // A late resume response must not replace a deck the child has already started.
  const keepSelection = () => {
    userFilteredRef.current = true;
    setResumeHydrated(true);
  };

  const setFilters = (cat: string, stage: VocabStageFilter) => {
    if (cat !== activeCat || stage !== activeStage) onBeforeFilterChange();
    keepSelection();
    setActiveCatState(cat);
    setActiveStageState(stage);
  };

  useEffect(() => {
    if (hasInitialFilter) return;
    let cancelled = false;
    void apiClient
      .getChildResume(childId)
      .then((bundle) => {
        if (cancelled || userFilteredRef.current) return;
        const saved = bundle.by_studio.vocab_wall?.cursor;
        const cat = readCursorString(saved, "category");
        const stage = readCursorString(saved, "sub_mode");
        if (VOCAB_CATEGORIES.some((c) => c.id === cat)) setActiveCatState(cat);
        if (VOCAB_STAGES.includes(stage as VocabStageFilter)) {
          setActiveStageState(stage as VocabStageFilter);
        }
        setResumeHydrated(true);
      })
      .catch(() => {
        if (!cancelled) console.warn("未能读取上次进度，手动选择前保留原记录。");
      });
    return () => {
      cancelled = true;
    };
  }, [childId, hasInitialFilter]);

  useEffect(() => {
    if (!resumeHydrated) return;
    const catLabel = VOCAB_CATEGORIES.find((c) => c.id === activeCat)?.label ?? "全部";
    apiClient.upsertChildResumeSafe(childId, "vocab_wall", {
      titleZh: "有声单词墙",
      subtitleZh: `分类：${catLabel}${activeStage !== "ALL" ? ` · ${activeStage}` : ""}`,
      cursor: { category: activeCat, sub_mode: activeStage },
    });
  }, [childId, activeCat, activeStage, resumeHydrated]);

  return { activeCat, activeStage, setFilters, keepSelection };
}
