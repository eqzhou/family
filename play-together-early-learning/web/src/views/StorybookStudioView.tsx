import { ArrowLeft, BookOpen, PlusCircle, Sparkles } from "lucide-react";
import { type ReactElement, useEffect, useRef, useState } from "react";
import { apiClient } from "../services/apiClient";
import { speakText, stopSpeaking } from "../speech/speechBridge";
import type { ChildProfile, IllustratedStorybook } from "../types/api";
import { ConfirmDeleteButton } from "../visualizers/ConfirmDeleteButton";
import { InlineRetryCard } from "../visualizers/InlineRetryCard";
import {
  type StorybookCreateDraft,
  StorybookCreatorPanel,
} from "../visualizers/StorybookCreatorPanel";
import { StorybookReaderPanel } from "../visualizers/StorybookReaderPanel";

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
  const [repainting, setRepainting] = useState<boolean>(false);
  const [autoPlaying, setAutoPlaying] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string>("");
  const [reloadSeq, setReloadSeq] = useState<number>(0);
  const [errorMsg, setErrorMsg] = useState<string>("");
  const autoPlayRunRef = useRef<number>(0);
  const showChineseRef = useRef<boolean>(true);
  showChineseRef.current = showChinese;

  const stopAutoPlay = () => {
    autoPlayRunRef.current += 1;
    setAutoPlaying(false);
    stopSpeaking();
  };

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
    const timer = window.setInterval(() => {
      apiClient
        .getStorybookDetail(child.id, activeBook.id)
        .then((fresh) => {
          setActiveBook(fresh);
          setShelf((prev) => prev.map((b) => (b.id === fresh.id ? fresh : b)));
        })
        .catch(() => undefined);
    }, 2500);
    return () => window.clearInterval(timer);
  }, [activeBook?.id, activeBook?.status, child.id]);

  const handleGenerateBook = async (draft: StorybookCreateDraft) => {
    if (creating) return;
    setCreating(true);
    setErrorMsg("");
    stopAutoPlay();
    try {
      const created = await apiClient.generateStorybook(child.id, draft);
      setShelf((prev) => [created, ...prev]);
      setActiveBook(created);
      setPageIdx(0);
      setTab("read");
      window.scrollTo({ top: 0, behavior: "smooth" });
      if (created.pages[0]) {
        void speakText(created.pages[0].english_text, "en-US");
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "短篇绘本编剧请求超时，请再试一次");
    } finally {
      setCreating(false);
    }
  };

  const handleRepaintCurrent = async () => {
    if (!activeBook || repainting) return;
    setRepainting(true);
    setErrorMsg("");
    try {
      const updated = await apiClient.repaintStorybookPage(
        child.id,
        activeBook.id,
        pageIdx + 1,
      );
      setActiveBook(updated);
      setShelf((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "本页重绘失败，请稍后重试");
    } finally {
      setRepainting(false);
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
        await speakText(pg.english_text, "en-US");
        if (autoPlayRunRef.current !== myRun) break;
        if (showChineseRef.current) {
          await speakText(pg.chinese_caption, "zh-CN");
          if (autoPlayRunRef.current !== myRun) break;
        }
      }
      await new Promise((r) => setTimeout(r, 650));
    }
    if (autoPlayRunRef.current === myRun) {
      setAutoPlaying(false);
    }
  };

  const handleDeleteBook = async (bookId: string) => {
    setErrorMsg("");
    stopAutoPlay();
    try {
      await apiClient.deleteStorybook(child.id, bookId);
      const nextShelf = shelf.filter((b) => b.id !== bookId);
      setShelf(nextShelf);
      if (activeBook?.id === bookId) {
        setActiveBook(nextShelf[0] ?? null);
        setPageIdx(0);
        if (nextShelf.length === 0) setTab("create");
      }
    } catch (err: unknown) {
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
              repaintingPage={repainting}
              onChangePage={(idx) => {
                if (autoPlaying) stopAutoPlay();
                setPageIdx(idx);
              }}
              onToggleChinese={() => setShowChinese((v) => !v)}
              onToggleAutoPlay={() => void handleAutoPlayBook()}
              onRepaintCurrentPage={() => void handleRepaintCurrent()}
            />
          )}

          <section className="flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-[#D89216]" />
                <h2 className="text-xl font-extrabold text-[#2B241E]">
                  家庭短篇绘本书架（共 {shelf.length} 本）
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setTab("create")}
                className="text-sm font-extrabold text-[#D96B43] hover:underline"
              >
                + 再编一本新故事
              </button>
            </div>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 md:grid-cols-3">
              {shelf.map((bk) => {
                const cover = bk.pages[0]?.image_url;
                const isSelected = activeBook?.id === bk.id;
                return (
                  <div
                    key={bk.id}
                    className={`flex flex-col justify-between gap-3 rounded-3xl border-2 p-4 transition ${
                      isSelected
                        ? "border-[#D96B43] bg-[#FFF9EB]"
                        : "border-[#2B241E] bg-[#FFFDF8]"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        stopAutoPlay();
                        setActiveBook(bk);
                        setPageIdx(0);
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }}
                      className="flex flex-col gap-2.5 text-left"
                    >
                      {cover ? (
                        <img
                          src={cover}
                          alt={bk.title_zh}
                          className="aspect-square w-full rounded-2xl border border-[#2B241E]/15 object-cover"
                        />
                      ) : (
                        <div className="flex aspect-square w-full items-center justify-center rounded-2xl bg-[#FAF6EE] text-xs font-extrabold text-[#68594B]">
                          水彩封面绘制中...
                        </div>
                      )}
                      <div>
                        <h3 className="font-extrabold text-[#2B241E]">{bk.title_zh}</h3>
                        <p className="text-xs font-semibold text-[#68594B]">{bk.title_en}</p>
                      </div>
                    </button>
                    <div className="flex items-center justify-between border-t border-[#2B241E]/10 pt-2 text-xs font-bold text-[#68594B]">
                      <span>
                        共 {bk.pages.length} 页{bk.status === "illustrating" ? "（绘制中）" : ""}
                      </span>
                      <ConfirmDeleteButton
                        ariaLabel="删除绘本"
                        onConfirmDelete={() => void handleDeleteBook(bk.id)}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
