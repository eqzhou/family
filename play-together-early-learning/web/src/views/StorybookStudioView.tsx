import { ArrowLeft, BookOpen, PlusCircle } from "lucide-react";
import { type ReactElement, useEffect, useRef, useState } from "react";
import { apiClient } from "../services/apiClient";
import { formatLocalDateKey, readCursorNumber, readCursorString } from "../services/resumeUi";
import { playSuccessChime } from "../speech/soundEffects";
import {
  clearSubmittedDraft,
  getStorybookDraft,
  hasStorybookDraft,
  type StorybookCreateDraft,
} from "../services/storybookDraft";
import { useStorybookShelf } from "../services/useStorybookShelf";
import { useStorybookNarration } from "../services/useStorybookNarration";
import type { ChildProfile, ResumeCursor } from "../types/api";
import { InlineRetryCard } from "../visualizers/InlineRetryCard";
import { StorybookCreatorPanel } from "../visualizers/StorybookCreatorPanel";
import { StorybookReaderPanel } from "../visualizers/StorybookReaderPanel";
import { StorybookShelfGrid } from "../visualizers/StorybookShelfGrid";

interface Props {
  child: ChildProfile;
  initialCursor?: ResumeCursor;
  onBack: () => void;
}

export function StorybookStudioView({ child, initialCursor, onBack }: Props): ReactElement {
  const { shelf, loading, loadError, syncDelayed, retry, addBook, updateBook, removeBook } = useStorybookShelf(child.id);
  const [resumeDraft] = useState(() => hasStorybookDraft(getStorybookDraft(child.id)));
  const [chosenTab, setTab] = useState<"read" | "create" | null>(() =>
    readCursorString(initialCursor, "book_id") ? "read" : null,
  );
  const emptyShelf = !loading && !loadError && shelf.length === 0;
  const tab = chosenTab ?? (resumeDraft || emptyShelf ? "create" : "read");
  const hasInitialBook = Boolean(readCursorString(initialCursor, "book_id"));
  const [cursor, setCursorState] = useState<{ id: string; page: number } | null>(() => {
    const bookId = readCursorString(initialCursor, "book_id");
    if (!bookId) return null;
    return { id: bookId, page: Math.max(0, readCursorNumber(initialCursor, "page_idx") ?? 0) };
  });
  const [resumeHydrated, setResumeHydrated] = useState<boolean>(hasInitialBook);
  const [starToast, setStarToast] = useState("");
  const userNavigatedRef = useRef<boolean>(hasInitialBook);
  const hydrationStartedRef = useRef<boolean>(hasInitialBook);
  const activeBook = shelf.find((book) => book.id === cursor?.id) ?? shelf[0];
  const pageIdx = activeBook && cursor?.id === activeBook.id ? Math.min(cursor.page, activeBook.pages.length - 1) : 0;
  const setCursor = (next: { id: string; page: number } | null) => {
    userNavigatedRef.current = true;
    setResumeHydrated(true);
    setCursorState(next);
  };
  const setPageIdx = (page: number) => {
    if (activeBook) setCursor({ id: activeBook.id, page });
  };
  const [showChinese, setShowChinese] = useState<boolean>(true);
  const narration = useStorybookNarration(activeBook, pageIdx, setPageIdx);
  const { autoPlaying, stop: stopAutoPlay } = narration;
  const [filling, setFilling] = useState(false);
  const [creating, setCreating] = useState<boolean>(false);
  const [repaintingTarget, setRepaintingTarget] = useState<{
    bookId: string;
    pageNumber: number;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string>("");
  const mountedRef = useRef<boolean>(true);

  useEffect(() => {
    if (hydrationStartedRef.current || shelf.length === 0) return;
    hydrationStartedRef.current = true;
    let cancelled = false;
    void apiClient
      .getChildResume(child.id)
      .then((bundle) => {
        if (cancelled || !mountedRef.current || userNavigatedRef.current) return;
        const saved = bundle.by_studio.storybook?.cursor;
        const savedBookId = readCursorString(saved, "book_id");
        if (savedBookId && shelf.some((b) => b.id === savedBookId)) {
          setCursorState({
            id: savedBookId,
            page: Math.max(0, readCursorNumber(saved, "page_idx") ?? 0),
          });
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled && mountedRef.current) setResumeHydrated(true);
      });
    return () => {
      cancelled = true;
    };
  }, [child.id, shelf]);

  useEffect(() => {
    if (resumeHydrated && activeBook && cursor?.id !== activeBook.id) {
      setCursorState({ id: activeBook.id, page: 0 });
    }
  }, [resumeHydrated, activeBook, cursor?.id]);

  useEffect(() => {
    if (!resumeHydrated || tab !== "read" || !activeBook || activeBook.pages.length === 0) return;
    const total = activeBook.pages.length;
    apiClient.upsertChildResumeSafe(child.id, "storybook", {
      titleZh: "短篇绘本屋",
      subtitleZh: `《${activeBook.title_zh}》第 ${pageIdx + 1}/${total} 页`,
      cursor: {
        book_id: activeBook.id,
        book_title: activeBook.title_zh,
        page_idx: pageIdx,
        total_pages: total,
      },
    });
    if (total > 1 && pageIdx === total - 1) {
      let cancelled = false;
      let timerId: number | null = null;
      const todayKey = formatLocalDateKey();
      void apiClient
        .awardChildStarSafe(child.id, {
          source: "storybook_read",
          delta: 2,
          reasonZh: `读完绘本《${activeBook.title_zh}》`,
          sourceKey: `storybook:read:${activeBook.id}:${todayKey}`,
        })
        .then((res) => {
          if (cancelled || !mountedRef.current || !res?.awarded) return;
          playSuccessChime();
          setStarToast(`读完《${activeBook.title_zh}》啦！星星罐 +${res.delta_applied} ⭐`);
          timerId = window.setTimeout(() => {
            if (mountedRef.current) setStarToast("");
          }, 4200);
        });
      return () => {
        cancelled = true;
        if (timerId !== null) window.clearTimeout(timerId);
      };
    }
  }, [resumeHydrated, child.id, tab, activeBook, pageIdx]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const handleGenerateBook = async (draft: StorybookCreateDraft) => {
    if (creating) return;
    setCreating(true);
    setErrorMsg("");
    stopAutoPlay();
    try {
      const created = await apiClient.generateStorybook(child.id, {
        ...draft,
        customIdea: draft.customIdea.trim(),
      });
      clearSubmittedDraft(child.id, draft);
      if (!mountedRef.current) return;
      addBook(created);
      setCursor({ id: created.id, page: 0 });
      setTab("read");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err: unknown) {
      if (!mountedRef.current) return;
      setErrorMsg(err instanceof Error ? err.message : "短篇绘本编剧请求超时，请再试一次");
    } finally {
      if (mountedRef.current) {
        setCreating(false);
      }
    }
  };

  const handleRepaintCurrent = async (instruction?: string) => {
    if (!activeBook || repaintingTarget || filling) return;
    const currentPage = activeBook.pages[pageIdx] ?? activeBook.pages[0];
    if (!currentPage) return;
    const targetBookId = activeBook.id;
    const targetPageNo = currentPage.page_number;
    setRepaintingTarget({ bookId: targetBookId, pageNumber: targetPageNo });
    setErrorMsg("");
    try {
      const updated = await apiClient.repaintStorybookPage(child.id, targetBookId, targetPageNo, instruction);
      if (!mountedRef.current) return;
      updateBook(updated);
    } catch (err: unknown) {
      if (!mountedRef.current) return;
      setErrorMsg(err instanceof Error ? err.message : "本页重绘失败，请稍后重试");
    } finally {
      if (mountedRef.current) {
        setRepaintingTarget(null);
      }
    }
  };

  const handleFillMissing = async () => {
    if (!activeBook || filling || repaintingTarget) return;
    setFilling(true);
    setErrorMsg("");
    try {
      const updated = await apiClient.fillMissingStorybookPages(child.id, activeBook.id);
      if (mountedRef.current) updateBook(updated);
    } catch (error: unknown) {
      if (mountedRef.current) setErrorMsg(error instanceof Error ? error.message : "补画缺页失败，请稍后重试");
    } finally { if (mountedRef.current) setFilling(false); }
  };

  const handleDeleteBook = async (bookId: string) => {
    setErrorMsg("");
    stopAutoPlay();
    try {
      await apiClient.deleteStorybook(child.id, bookId);
      if (!mountedRef.current) return;
      removeBook(bookId);
      if (shelf.length === 1 && shelf[0].id === bookId) setTab("create");
    } catch (err: unknown) {
      if (!mountedRef.current) return;
      setErrorMsg(err instanceof Error ? err.message : "删除绘本失败，请稍后重试");
    }
  };

  return (
    <div className="mx-auto flex min-h-screen max-w-4xl flex-col gap-6 px-4 py-6 sm:px-8">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => {
            stopAutoPlay();
            onBack();
          }}
          className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#2B241E]/20 bg-[#FFFDF8] px-4 py-2 text-sm font-bold text-[#2B241E] hover:bg-[#F3EAD8]"
        >
          <ArrowLeft className="h-4 w-4" /> 返回分科工坊
        </button>

        <div className="flex rounded-2xl border-2 border-[#2B241E] bg-[#FAF6EE] p-1 text-xs font-extrabold sm:text-sm">
          <button
            type="button"
            aria-pressed={tab === "read"}
            onClick={() => setTab("read")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 transition ${
              tab === "read" ? "bg-[#F6D58E] text-[#2B241E]" : "text-[#68594B]"
            }`}
          >
            <BookOpen className="h-4 w-4" /> 阅读与书架 ({shelf.length})
          </button>
          <button
            type="button"
            aria-pressed={tab === "create"}
            onClick={() => {
              stopAutoPlay();
              setTab("create");
            }}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 transition ${
              tab === "create" ? "bg-[#F6D58E] text-[#2B241E]" : "text-[#68594B]"
            }`}
          >
            <PlusCircle className="h-4 w-4" /> 创作新绘本
          </button>
        </div>
      </header>

      {starToast && (
        <div className="animate-pop rounded-2xl border-2 border-[#D89216]/50 bg-[#FEF6E0] px-4 py-2.5 text-center text-sm font-extrabold text-[#7D520A]">
          ✨ {starToast}
        </div>
      )}

      {syncDelayed && <p role="status" className="text-sm font-bold text-[#68594B]">暂时连不上书架，正在重试更新插画进度。</p>}
      {tab === "create" ? (
        <StorybookCreatorPanel
          childId={child.id}
          creating={creating}
          errorMsg={errorMsg}
          onSubmit={(draft) => void handleGenerateBook(draft)}
        />
      ) : loading && !shelf.length ? (
        <p role="status" className="text-center font-bold text-[#68594B]">正在打开书架…</p>
      ) : loadError && !shelf.length ? (
        <InlineRetryCard message={loadError} onRetry={retry} retryLabel="重新加载书架" />
      ) : shelf.length === 0 ? (
        <section className="flex flex-col items-center gap-4 rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] p-10 text-center">
          <p className="text-lg font-extrabold text-[#2B241E]">书架还是空的，快来编第一本绘本吧！</p>
          <button
            type="button"
            onClick={() => setTab("create")}
            className="rounded-full border-2 border-[#2B241E] bg-[#D96B43] px-6 py-2.5 text-sm font-extrabold text-white"
          >
            去创作新绘本 →
          </button>
        </section>
      ) : (
        <>
          {errorMsg && (
            <div className="rounded-2xl border-2 border-[#D96B43] bg-[#FFF5EE] px-4 py-3 text-sm font-bold text-[#D96B43]">
              {errorMsg}
            </div>
          )}
          {activeBook && (
            <StorybookReaderPanel
              book={activeBook}
              pageIdx={pageIdx}
              showChinese={showChinese}
              autoPlaying={autoPlaying}
              speechMode={narration.mode}
              speechSpeed={narration.speed}
              onSpeechMode={narration.changeMode}
              onSpeechSpeed={narration.changeSpeed}
              onReadCurrent={narration.readCurrent}
              fillBusy={filling}
              onFillMissing={() => void handleFillMissing()}
              repaintBusy={Boolean(repaintingTarget) || filling}
              repaintingPage={
                repaintingTarget?.bookId === activeBook.id &&
                repaintingTarget.pageNumber ===
                  (activeBook.pages[pageIdx]?.page_number ?? activeBook.pages[0]?.page_number)
              }
              onChangePage={narration.turnPage}
              onManualSpeak={stopAutoPlay}
              onToggleChinese={() => {
                stopAutoPlay();
                setShowChinese((v) => !v);
              }}
              onToggleAutoPlay={narration.toggle}
              onRepaintCurrentPage={(instruction) => void handleRepaintCurrent(instruction)}
            />
          )}

          <StorybookShelfGrid
            shelf={shelf}
            activeBookId={activeBook?.id ?? null}
            onSelectBook={(bk) => {
              stopAutoPlay();
              setCursor({ id: bk.id, page: 0 });
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            onCreateNew={() => {
              stopAutoPlay();
              setTab("create");
            }}
            onDeleteBook={(bookId) => void handleDeleteBook(bookId)}
          />
        </>
      )}
    </div>
  );
}
