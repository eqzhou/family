import { useEffect, useRef, useState } from "react";
import type {
  BedtimeLanguageMode,
  BedtimePlaylistResponse,
  ResumeCursor,
} from "../types/api";
import { apiClient } from "./apiClient";
import { readCursorNumber, readCursorString } from "./resumeUi";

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
}: UseBedtimeResumeArgs) {
  const userChose = useRef(false);
  const [hydrated, setHydrated] = useState(false);
  const startedHydrationRef = useRef(false);
  const positionRef = useRef({ itemIdx, pageIdx });
  positionRef.current = { itemIdx, pageIdx };
  const onRestoreRef = useRef(onRestore);
  onRestoreRef.current = onRestore;

  useEffect(() => {
    userChose.current = false;
    startedHydrationRef.current = false;
    setHydrated(false);
  }, [childId]);

  useEffect(() => {
    if (userChose.current || !playlist || playlist.items.length === 0 || startedHydrationRef.current) return;
    startedHydrationRef.current = true;
    let cancelled = false;
    let settled = false;
    const applyCursor = (cursor: ResumeCursor | undefined) => {
      if (!cursor || cancelled || userChose.current) return;
      if (positionRef.current.itemIdx !== itemIdx || positionRef.current.pageIdx !== pageIdx) return;
      const bookId = readCursorString(cursor, "book_id");
      const foundIdx = bookId ? playlist.items.findIndex((it) => it.book.id === bookId) : -1;
      const rawPage = foundIdx < 0 ? 0 : Math.floor(readCursorNumber(cursor, "page_idx") ?? 0);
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
      .then((bundle) => {
        if (cancelled || userChose.current) return;
        applyCursor(bundle.by_studio.bedtime_nest?.cursor);
        settled = true;
        setHydrated(true);
      })
      .catch(() => {
        if (!cancelled) {
          console.warn("晚安故事进度读取失败，保留上次记录。");
          settled = true;
          setHydrated(true);
        }
      });
    return () => {
      cancelled = true;
      if (!settled) startedHydrationRef.current = false;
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
  }, [hydrated, childId, playlist, itemIdx, pageIdx, languageMode, sleepMinutes]);

  return () => {
    userChose.current = true;
    setHydrated(true);
  };
}
