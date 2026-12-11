import { useEffect, useRef } from "react";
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
}: UseBedtimeResumeArgs): void {
  const restoredRef = useRef(false);
  const onRestoreRef = useRef(onRestore);
  onRestoreRef.current = onRestore;

  useEffect(() => {
    restoredRef.current = false;
  }, [childId]);

  useEffect(() => {
    if (!playlist || playlist.items.length === 0 || restoredRef.current) return;
    restoredRef.current = true;
    const applyCursor = (cursor: ResumeCursor | undefined) => {
      if (!cursor) return;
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
      return;
    }
    void apiClient
      .getChildResume(childId)
      .then((bundle) => applyCursor(bundle.by_studio.bedtime_nest?.cursor))
      .catch(() => undefined);
  }, [childId, playlist, initialCursor]);

  useEffect(() => {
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
      const todayKey = new Date().toISOString().slice(0, 10);
      void apiClient.awardChildStarSafe(childId, {
        source: "bedtime_read",
        delta: 2,
        reasonZh: `听完晚安故事《${activeItem.book.title_zh}》`,
        sourceKey: `bedtime:read:${activeItem.book.id}:${todayKey}`,
      });
    }
  }, [childId, playlist, itemIdx, pageIdx, languageMode, sleepMinutes]);
}
