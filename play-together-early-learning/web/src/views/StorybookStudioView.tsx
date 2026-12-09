import { ArrowLeft, BookOpen, PlusCircle } from "lucide-react";
import { type ReactElement, useEffect, useRef, useState } from "react";
import { apiClient } from "../services/apiClient";
import { speakText, stopSpeaking } from "../speech/speechBridge";
import type { ChildProfile, IllustratedStorybook } from "../types/api";
import { InlineRetryCard } from "../visualizers/InlineRetryCard";
import {
  type StorybookCreateDraft,
  StorybookCreatorPanel,
} from "../visualizers/StorybookCreatorPanel";
import { StorybookReaderPanel } from "../visualizers/StorybookReaderPanel";
import { StorybookShelfGrid } from "../visualizers/StorybookShelfGrid";

interface Props {
  child: ChildProfile;
  onBack: () => void;
}

export function StorybookStudioView({ child, onBack }: Props): ReactElement {
  const [tab, setTab] = useState<"read" | "create">("read");
  const [shelf, setShelf] = useState<IllustratedStorybook[]>([]);
  const [activeBook, setActiveBook] = useState<IllustratedStorybook | null>(null);
  const [pageIdx, setPageIdx] = useState<number>(0);
  const [showChinese, setShowChinese] = useState<boolean>(true);
  const [creating, setCreating] = useState<boolean>(false);
  const [repaintingTarget, setRepaintingTarget] = useState<{
    bookId: string;
    pageNumber: number;
  } | null>(null);
  const [autoPlaying, setAutoPlaying] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string>("");
  const [reloadSeq, setReloadSeq] = useState<number>(0);
  const [errorMsg, setErrorMsg] = useState<string>("");
  const autoPlayRunRef = useRef<number>(0);
  const showChineseRef = useRef<boolean>(true);
  const mountedRef = useRef<boolean>(true);
  const activeBookIdRef = useRef<string | null>(null);
  showChineseRef.current = showChinese;
  activeBookIdRef.current = activeBook?.id ?? null;

  const stopAutoPlay = () => {
    autoPlayRunRef.current += 1;
    setAutoPlaying(false);
    stopSpeaking();
  };

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoadError("");
    apiClient
      .listStorybooks(child.id)
      .then((books) => {
        if (cancelled) return;
        setShelf(books);
        if (books.length > 0) {
          setActiveBook(books[0]);
          setTab("read");
        } else {
          setTab("create");
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : "绘本书架加载失败，请重试");
        }
      });
    return () => {
      cancelled = true;
      stopAutoPlay();
    };
  }, [child.id, reloadSeq]);

  useEffect(() => {
    if (!activeBook || activeBook.status !== "illustrating") return;
    let cancelled = false;
    const pollBookId = activeBook.id;
    let inFlight = false;
    const timer = window.setInterval(() => {
      if (inFlight) return;
      inFlight = true;
      apiClient
        .getStorybookDetail(child.id, pollBookId)
        .then((fresh) => {
          if (cancelled || !mountedRef.current) return;
          setShelf((prev) =>
            prev.some((b) => b.id === fresh.id)
              ? prev.map((b) => (b.id === fresh.id ? fresh : b))
              : prev,
          );
          if (activeBookIdRef.current === pollBookId) {
            setActiveBook(fresh);
          }
        })
        .catch(() => undefined)
        .finally(() => { inFlight = false; });
    }, 2500);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [activeBook?.id, activeBook?.status, child.id]);

  const handleGenerateBook = async (draft: StorybookCreateDraft) => {
    if (creating) return;
    setCreating(true);
    setErrorMsg("");
    stopAutoPlay();
    try {
      const created = await apiClient.generateStorybook(child.id, draft);
      if (!mountedRef.current) return;
      setShelf((prev) => [created, ...prev]);
      setActiveBook(created);
      setPageIdx(0);
      setTab("read");
      window.scrollTo({ top: 0, behavior: "smooth" });
      if (created.pages[0]) {
        void speakText(created.pages[0].english_text, "en-US");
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
      setShelf((prev) =>
        prev.some((b) => b.id === updated.id)
          ? prev.map((b) => (b.id === updated.id ? updated : b))
          : prev,
      );
      if (activeBookIdRef.current === targetBookId) {
        setActiveBook(updated);
      }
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
    const myRun = autoPlayRunRef.current + 1;
    autoPlayRunRef.current = myRun;
    setAutoPlaying(true);
    for (let i = 0; i < activeBook.pages.length; i += 1) {
      if (autoPlayRunRef.current !== myRun) break;
      setPageIdx(i);
      const pg = activeBook.pages[i];
      if (pg) {
        const enDone = await speakText(pg.english_text, "en-US");
        if (!enDone || autoPlayRunRef.current !== myRun) break;
        if (showChineseRef.current) {
          const zhDone = await speakText(pg.chinese_caption, "zh-CN");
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
      setShelf((prev) => {
        const nextShelf = prev.filter((b) => b.id !== bookId);
        if (activeBookIdRef.current === bookId) {
          setActiveBook(nextShelf[0] ?? null);
          setPageIdx(0);
          if (nextShelf.length === 0) setTab("create");
        }
        return nextShelf;
      });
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
            onClick={() => setTab("read")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 transition ${
              tab === "read" ? "bg-[#F6D58E] text-[#2B241E]" : "text-[#68594B]"
            }`}
          >
            <BookOpen className="h-4 w-4" /> 阅读与书架 ({shelf.length})
          </button>
          <button
            type="button"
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

      {loadError ? (
        <InlineRetryCard
          message={loadError}
          onRetry={() => setReloadSeq((n) => n + 1)}
          retryLabel="重新加载书架"
        />
      ) : tab === "create" ? (
        <StorybookCreatorPanel
          creating={creating}
          errorMsg={errorMsg}
          onSubmit={(draft) => void handleGenerateBook(draft)}
        />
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
              onToggleChinese={() => setShowChinese((v) => !v)}
              onToggleAutoPlay={() => void handleAutoPlayBook()}
              onRepaintCurrentPage={() => void handleRepaintCurrent()}
            />
          )}

          <StorybookShelfGrid
            shelf={shelf}
            activeBookId={activeBook?.id ?? null}
            onSelectBook={(bk) => {
              stopAutoPlay();
              setActiveBook(bk);
              setPageIdx(0);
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
