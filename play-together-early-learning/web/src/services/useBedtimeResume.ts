import { useEffect, useRef, useState } from "react";
import type {
  BedtimeLanguageMode,
  BedtimePlaylistResponse,
  ResumeCursor,
} from "../types/api";
import { apiClient } from "./apiClient";
import { formatLocalDateKey, readCursorNumber, readCursorString } from "./resumeUi";

interface UseBedtimeResumeArgs {
  childId: string;
  initialCursor?: ResumeCursor;
  playlist: BedtimePlaylistResponse | null;
  itemIdx: number;
  pageIdx: number;
  languageMode: BedtimeLanguageMode;
  sleepMinutes: number;
  onRestore: (patch: {
    itemIdx: number;
    pageIdx: number;
    languageMode?: BedtimeLanguageMode;
    sleepMinutes?: number;
  }) => void;
}

export function useBedtimeResume({
  childId,
  initialCursor,
  playlist,
  itemIdx,
  pageIdx,
  languageMode,
  sleepMinutes,
  onRestore,
}: UseBedtimeResumeArgs): string {
  const [hydrated, setHydrated] = useState(false);
  const [starToast, setStarToast] = useState("");
  const startedHydrationRef = useRef(false);
  const onRestoreRef = useRef(onRestore);
  onRestoreRef.current = onRestore;

  useEffect(() => {
    startedHydrationRef.current = false;
    setHydrated(false);
    setStarToast("");
  }, [childId]);

  useEffect(() => {
    if (!playlist || playlist.items.length === 0 || startedHydrationRef.current) return;
    startedHydrationRef.current = true;
    let cancelled = false;
    const applyCursor = (cursor: ResumeCursor | undefined) => {
      if (!cursor || cancelled) return;
      const bookId = readCursorString(cursor, "book_id");
      const foundIdx = bookId ? playlist.items.findIndex((it) => it.book.id === bookId) : -1;
      const rawPage = readCursorNumber(cursor, "page_idx") ?? 0;
      const rawLang = readCursorString(cursor, "language_mode");
      const rawSleep = readCursorNumber(cursor, "sleep_minutes");
      const targetItemIdx = foundIdx >= 0 ? foundIdx : 0;
      const maxPage = Math.max(0, (playlist.items[targetItemIdx]?.book.pages.length ?? 1) - 1);
      onRestoreRef.current({
        itemIdx: targetItemIdx,
        pageIdx: Math.min(Math.max(0, rawPage), maxPage),
        languageMode:
          rawLang === "zh" || rawLang === "en" || rawLang === "bilingual" ? rawLang : undefined,
        sleepMinutes: rawSleep !== null && rawSleep >= 0 && rawSleep <= 60 ? rawSleep : undefined,
      });
    };

    if (initialCursor && Object.keys(initialCursor).length > 0) {
      applyCursor(initialCursor);
      setHydrated(true);
      return;
    }
    void apiClient
      .getChildResume(childId)
      .then((bundle) => applyCursor(bundle.by_studio.bedtime_nest?.cursor))
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setHydrated(true);
      });
    return () => {
      cancelled = true;
    };
  }, [childId, playlist, initialCursor]);

  useEffect(() => {
    if (!hydrated) return;
    const activeItem = playlist?.items[itemIdx];
    if (!activeItem) return;
    const total = Math.max(1, activeItem.book.pages.length);
    const safePage = Math.min(pageIdx, total - 1);
    apiClient.upsertChildResumeSafe(childId, "bedtime_nest", {
      titleZh: "故事窝·晚安伴睡",
      subtitleZh: `《${activeItem.book.title_zh}》第 ${safePage + 1}/${total} 页`,
      cursor: {
        book_id: activeItem.book.id,
        book_title: activeItem.book.title_zh,
        page_idx: safePage,
        total_pages: total,
        language_mode: languageMode,
        sleep_minutes: sleepMinutes,
      },
    });
    if (total > 1 && safePage === total - 1) {
      let timerId: number | null = null;
      let cancelled = false;
      const todayKey = formatLocalDateKey();
      void apiClient
        .awardChildStarSafe(childId, {
          source: "bedtime_read",
          delta: 2,
          reasonZh: `听完晚安故事《${activeItem.book.title_zh}》`,
          sourceKey: `bedtime:read:${activeItem.book.id}:${todayKey}`,
        })
        .then((res) => {
          if (cancelled || !res?.awarded) return;
          setStarToast(`晚安故事听完啦！星星罐 +${res.delta_applied} ⭐`);
          timerId = window.setTimeout(() => setStarToast(""), 4500);
        });
      return () => {
        cancelled = true;
        if (timerId !== null) window.clearTimeout(timerId);
      };
    }
  }, [hydrated, childId, playlist, itemIdx, pageIdx, languageMode, sleepMinutes]);

  return starToast;
}
