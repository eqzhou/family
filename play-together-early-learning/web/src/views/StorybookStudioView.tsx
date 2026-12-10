import { ArrowLeft, BookOpen, PlusCircle } from "lucide-react";
import { type ReactElement, useEffect, useRef, useState } from "react";
import { apiClient } from "../services/apiClient";
import {
  clearSubmittedDraft,
  getStorybookDraft,
  hasStorybookDraft,
  type StorybookCreateDraft,
} from "../services/storybookDraft";
import { useStorybookShelf } from "../services/useStorybookShelf";
import { speakText, stopSpeaking } from "../speech/speechBridge";
import type { ChildProfile } from "../types/api";
import { InlineRetryCard } from "../visualizers/InlineRetryCard";
import { StorybookCreatorPanel } from "../visualizers/StorybookCreatorPanel";
import { StorybookReaderPanel } from "../visualizers/StorybookReaderPanel";
import { StorybookShelfGrid } from "../visualizers/StorybookShelfGrid";

interface Props {
  child: ChildProfile;
  onBack: () => void;
}

export function StorybookStudioView({ child, onBack }: Props): ReactElement {
  const { shelf, loading, loadError, syncDelayed, retry, addBook, updateBook, removeBook } = useStorybookShelf(child.id);
  const [resumeDraft] = useState(() => hasStorybookDraft(getStorybookDraft(child.id)));
  const [chosenTab, setTab] = useState<"read" | "create" | null>(null);
  const emptyShelf = !loading && !loadError && shelf.length === 0;
  const tab = chosenTab ?? (resumeDraft || emptyShelf ? "create" : "read");
  const [cursor, setCursor] = useState<{ id: string; page: number } | null>(null);
  const activeBook = shelf.find((book) => book.id === cursor?.id) ?? shelf[0];
  const pageIdx = activeBook && cursor?.id === activeBook.id ? Math.min(cursor.page, activeBook.pages.length - 1) : 0;
  const setPageIdx = (page: number) => {
    if (activeBook) setCursor({ id: activeBook.id, page });
  };
  const [showChinese, setShowChinese] = useState<boolean>(true);
  const [creating, setCreating] = useState<boolean>(false);
  const [repaintingTarget, setRepaintingTarget] = useState<{
    bookId: string;
    pageNumber: number;
  } | null>(null);
  const [autoPlaying, setAutoPlaying] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>("");
  const autoPlayRunRef = useRef<number>(0);
  const showChineseRef = useRef<boolean>(true);
  const mountedRef = useRef<boolean>(true);
  const activeBookIdRef = useRef<string | null>(null);
  showChineseRef.current = showChinese;
  activeBookIdRef.current = activeBook?.id ?? null;

  useEffect(() => {
    if (activeBook && cursor?.id !== activeBook.id) {
      setCursor({ id: activeBook.id, page: 0 });
    }
  }, [activeBook, cursor?.id]);

  const stopAutoPlay = () => {
    autoPlayRunRef.current += 1;
    setAutoPlaying(false);
    stopSpeaking();
  };

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      autoPlayRunRef.current += 1;
      stopSpeaking();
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
      if (created.pages[0]) {
        void speakText(created.pages[0].english_text, "en-US", { style: "story_en" });
      }
    } catch (err: unknown) {
      if (!mountedRef.current) return;
      setErrorMsg(err instanceof Error ? err.message : "短篇绘本编剧请求超时，请再试一次");
    } finally {
      if (mountedRef.current) {
        setCreating(false);
      }
    }
  };

  const handleRepaintCurrent = async () => {
    if (!activeBook || repaintingTarget) return;
    const currentPage = activeBook.pages[pageIdx] ?? activeBook.pages[0];
    if (!currentPage) return;
    const targetBookId = activeBook.id;
    const targetPageNo = currentPage.page_number;
    setRepaintingTarget({ bookId: targetBookId, pageNumber: targetPageNo });
    setErrorMsg("");
    try {
      const updated = await apiClient.repaintStorybookPage(child.id, targetBookId, targetPageNo);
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

  const handleAutoPlayBook = async () => {
    if (!activeBook) return;
    if (autoPlaying) {
      stopAutoPlay();
      return;
    }
    stopSpeaking();
    const myRun = autoPlayRunRef.current + 1;
    autoPlayRunRef.current = myRun;
    setAutoPlaying(true);
    for (let i = pageIdx; i < activeBook.pages.length; i += 1) {
      if (autoPlayRunRef.current !== myRun || activeBookIdRef.current !== activeBook.id) break;
      setPageIdx(i);
      const pg = activeBook.pages[i];
      if (pg) {
        const enDone = await speakText(pg.english_text, "en-US", { style: "story_en" });
        if (!enDone || autoPlayRunRef.current !== myRun) break;
        if (showChineseRef.current) {
          const zhDone = await speakText(pg.chinese_caption, "zh-CN", { style: "story_zh" });
          if (!zhDone || autoPlayRunRef.current !== myRun) break;
        }
      }
      await new Promise((r) => setTimeout(r, 650));
    }
    if (autoPlayRunRef.current === myRun && mountedRef.current) {
      setAutoPlaying(false);
    }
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
              repaintBusy={Boolean(repaintingTarget)}
              repaintingPage={
                repaintingTarget?.bookId === activeBook.id &&
                repaintingTarget.pageNumber ===
                  (activeBook.pages[pageIdx]?.page_number ?? activeBook.pages[0]?.page_number)
              }
              onChangePage={(idx) => {
                if (autoPlaying) stopAutoPlay();
                setPageIdx(idx);
              }}
              onManualSpeak={() => {
                if (autoPlaying) {
                  autoPlayRunRef.current += 1;
                  setAutoPlaying(false);
                }
              }}
              onToggleChinese={() => {
                stopAutoPlay();
                setShowChinese((v) => !v);
              }}
              onToggleAutoPlay={() => void handleAutoPlayBook()}
              onRepaintCurrentPage={() => void handleRepaintCurrent()}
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
