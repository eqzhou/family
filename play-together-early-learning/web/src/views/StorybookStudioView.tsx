import { type ReactElement, useEffect, useRef, useState } from "react";
import { apiClient } from "../services/apiClient";
import { readCursorNumber, readCursorString } from "../services/resumeUi";
import {
  clearSubmittedDraft,
  getStorybookDraft,
  hasStorybookDraft,
  type StorybookCreateDraft,
} from "../services/storybookDraft";
import type { StorybookPatchPayload } from "../services/storybookApi";
import { useChildStars } from "../services/useChildStars";
import { useReadingReward } from "../services/useReadingReward";
import { useStorybookNarration } from "../services/useStorybookNarration";
import { useStorybookShelf } from "../services/useStorybookShelf";
import type { ChildProfile, ChildStarSummary, ResumeCursor, VocabWallItem } from "../types/api";
import { CelebrationBurst } from "../visualizers/CelebrationBurst";
import { InlineRetryCard } from "../visualizers/InlineRetryCard";
import { StorybookCreatorPanel } from "../visualizers/StorybookCreatorPanel";
import { StorybookEditorModal } from "../visualizers/StorybookEditorModal";
import { StorybookReaderPanel } from "../visualizers/StorybookReaderPanel";
import { StorybookShelfGrid } from "../visualizers/StorybookShelfGrid";
import { StorybookStudioHeader } from "../visualizers/StorybookStudioHeader";

interface Props {
  child: ChildProfile;
  initialCursor?: ResumeCursor;
  starSummary?: ChildStarSummary | null;
  onBack: () => void;
  onOpenBedtime?: (bookId: string) => void;
}

export function StorybookStudioView({
  child,
  initialCursor,
  starSummary,
  onBack,
  onOpenBedtime,
}: Props): ReactElement {
  const starState = useChildStars(child.id, starSummary);
  const { shelf, loading, loadError, syncDelayed, retry, addBook, updateBook, removeBook } =
    useStorybookShelf(child.id);
  const illustratedBooks = shelf.filter((book) => !book.theme.startsWith("bedtime:"));
  const bedtimeBooks = onOpenBedtime ? shelf.filter((book) => book.theme.startsWith("bedtime:")) : [];
  const [resumeDraft] = useState(() => hasStorybookDraft(getStorybookDraft(child.id)));
  const [chosenTab, setTab] = useState<"read" | "create" | null>(() => {
    if (readCursorString(initialCursor, "book_id")) return "read";
    if (readCursorString(initialCursor, "tab") === "create") return "create";
    return null;
  });
  const emptyShelf = !loading && !loadError && illustratedBooks.length === 0 && bedtimeBooks.length === 0;
  const tab = chosenTab ?? (resumeDraft || emptyShelf ? "create" : "read");
  const hasInitialBook = Boolean(readCursorString(initialCursor, "book_id"));
  const [cursor, setCursorState] = useState<{ id: string; page: number } | null>(() => {
    const bookId = readCursorString(initialCursor, "book_id");
    return bookId ? { id: bookId, page: Math.max(0, Math.floor(readCursorNumber(initialCursor, "page_idx") ?? 0)) } : null;
  });
  const [resumeHydrated, setResumeHydrated] = useState(hasInitialBook);
  const [vocabWords, setVocabWords] = useState<VocabWallItem[]>([]);
  const [editorOpen, setEditorOpen] = useState(false);
  const [sequelBusy, setSequelBusy] = useState(false);
  const [createToast, setCreateToast] = useState("");
  const { starToast, finish, finishedIds } = useReadingReward(child.id, "storybook", (delta) =>
    starState.applyServerEarned(delta),
  );
  const userNavigatedRef = useRef(hasInitialBook);
  const hydrationStartedRef = useRef(hasInitialBook);
  const mountedRef = useRef(true);
  const activeBook = illustratedBooks.find((book) => book.id === cursor?.id) ?? illustratedBooks[0];
  const pageIdx = activeBook && cursor?.id === activeBook.id ? Math.min(cursor.page, activeBook.pages.length - 1) : 0;

  const setCursor = (next: { id: string; page: number } | null) => {
    userNavigatedRef.current = true;
    setResumeHydrated(true);
    setCursorState(next);
  };
  const markFinished = (bk: NonNullable<typeof activeBook>) => {
    finish(bk);
    if (!bk.is_read) {
      void apiClient.patchStorybook(bk.id, { is_read: true }).then((u) => {
        if (mountedRef.current) updateBook(u);
      }).catch(() => undefined);
    }
  };
  const narration = useStorybookNarration(
    activeBook,
    pageIdx,
    (p) => { if (activeBook) setCursor({ id: activeBook.id, page: p }); },
    markFinished,
  );
  const [showChinese, setShowChinese] = useState(true);
  const [filling, setFilling] = useState(false);
  const [creating, setCreating] = useState(false);
  const [repaintingTarget, setRepaintingTarget] = useState<{ bookId: string; pageNumber: number } | null>(null);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    mountedRef.current = true;
    void apiClient.getVocabWall(child.id).then((res) => {
      if (mountedRef.current) setVocabWords(res.words);
    }).catch(() => undefined);
    return () => { mountedRef.current = false; };
  }, [child.id]);

  useEffect(() => {
    if (resumeHydrated || hydrationStartedRef.current || shelf.length === 0) return;
    hydrationStartedRef.current = true;
    let cancelled = false;
    void apiClient.getChildResume(child.id).then((bundle) => {
      if (cancelled || !mountedRef.current || userNavigatedRef.current) return;
      const saved = bundle.by_studio.storybook?.cursor;
      const savedBookId = readCursorString(saved, "book_id");
      if (savedBookId && illustratedBooks.some((b) => b.id === savedBookId)) {
        setCursorState({ id: savedBookId, page: Math.max(0, Math.floor(readCursorNumber(saved, "page_idx") ?? 0)) });
      }
      setResumeHydrated(true);
    }).catch(() => {
      if (!cancelled) {
        if (!userNavigatedRef.current) setErrorMsg("暂时无法读取上次进度，可以手动选书。");
        setResumeHydrated(true);
      }
    });
    return () => { cancelled = true; };
  }, [child.id, shelf, resumeHydrated]);

  useEffect(() => {
    if (resumeHydrated && activeBook && cursor?.id !== activeBook.id) setCursorState({ id: activeBook.id, page: 0 });
  }, [resumeHydrated, activeBook, cursor?.id]);

  useEffect(() => {
    if (!resumeHydrated || tab !== "read" || !activeBook || activeBook.pages.length === 0) return;
    apiClient.upsertChildResumeSafe(child.id, "storybook", {
      titleZh: "短篇绘本屋",
      subtitleZh: `《${activeBook.title_zh}》第 ${pageIdx + 1}/${activeBook.pages.length} 页`,
      cursor: { book_id: activeBook.id, book_title: activeBook.title_zh, page_idx: pageIdx, total_pages: activeBook.pages.length },
    });
  }, [resumeHydrated, child.id, tab, activeBook, pageIdx]);

  const toastTimerRef = useRef<number | null>(null);
  useEffect(() => () => {
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
  }, []);
  const showToast = (msg: string) => {
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    setCreateToast(msg);
    toastTimerRef.current = window.setTimeout(() => {
      toastTimerRef.current = null;
      if (mountedRef.current) setCreateToast("");
    }, 4200);
  };

  const handleGenerateBook = async (draft: StorybookCreateDraft) => {
    if (creating) return;
    setCreating(true);
    setErrorMsg("");
    narration.stop();
    try {
      const created = await apiClient.generateStorybook(child.id, { ...draft, customIdea: draft.customIdea.trim() });
      clearSubmittedDraft(child.id, draft);
      if (!mountedRef.current) return;
      addBook(created);
      void starState.refreshStars(2);
      showToast(`新绘本《${created.title_zh}》诞生啦！星星罐 +2 ⭐`);
      setCursor({ id: created.id, page: 0 });
      setTab("read");
    } catch (err: unknown) {
      if (mountedRef.current) setErrorMsg(err instanceof Error ? err.message : "短篇绘本编剧请求超时，请再试一次");
    } finally {
      if (mountedRef.current) setCreating(false);
    }
  };

  const handlePatchBook = async (bookId: string, patch: StorybookPatchPayload) => {
    const updated = await apiClient.patchStorybook(bookId, patch);
    if (mountedRef.current) {
      updateBook(updated);
      showToast("已保存绘本修改！");
    }
  };

  const handleCreateSequel = async () => {
    if (!activeBook || sequelBusy) return;
    setSequelBusy(true);
    setErrorMsg("");
    narration.stop();
    try {
      const sequel = await apiClient.createStorybookSequel(activeBook.id);
      if (!mountedRef.current) return;
      addBook(sequel);
      void starState.refreshStars(2);
      showToast(`续集《${sequel.title_zh}》已生成！星星罐 +2 ⭐`);
      setCursor({ id: sequel.id, page: 0 });
    } catch (err: unknown) {
      if (mountedRef.current) setErrorMsg(err instanceof Error ? err.message : "续写第 2 集失败，请稍后重试");
    } finally {
      if (mountedRef.current) setSequelBusy(false);
    }
  };

  const handleRepaintCurrent = async (instruction?: string) => {
    if (!activeBook || repaintingTarget || filling) return;
    const currentPage = activeBook.pages[pageIdx] ?? activeBook.pages[0];
    if (!currentPage) return;
    setRepaintingTarget({ bookId: activeBook.id, pageNumber: currentPage.page_number });
    setErrorMsg("");
    try {
      const updated = await apiClient.repaintStorybookPage(child.id, activeBook.id, currentPage.page_number, instruction);
      if (mountedRef.current) updateBook(updated);
    } catch (err: unknown) {
      if (mountedRef.current) setErrorMsg(err instanceof Error ? err.message : "本页重绘失败，请稍后重试");
    } finally {
      if (mountedRef.current) setRepaintingTarget(null);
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
    } finally {
      if (mountedRef.current) setFilling(false);
    }
  };

  const handleDeleteBook = async (bookId: string) => {
    setErrorMsg("");
    narration.stop();
    try {
      await apiClient.deleteStorybook(child.id, bookId);
      if (!mountedRef.current) return;
      removeBook(bookId);
      if (shelf.length === 1 && shelf[0].id === bookId) setTab("create");
    } catch (err: unknown) {
      if (mountedRef.current) setErrorMsg(err instanceof Error ? err.message : "删除绘本失败，请稍后重试");
    }
  };

  return (
    <div className="mx-auto flex min-h-screen max-w-4xl flex-col gap-6 px-4 py-6 sm:px-8">
      <CelebrationBurst burstKey={starState.burstKey} />
      <StorybookStudioHeader
        tab={tab} illustratedCount={illustratedBooks.length} availableStars={starState.availableStars}
        burstKey={starState.burstKey}
        onBack={() => { narration.stop(); onBack(); }}
        onSelectTab={(nextTab) => { if (nextTab === "create") narration.stop(); setTab(nextTab); }}
      />
      {(createToast || starToast) && (
        <div role="status" className="animate-pop rounded-2xl border-2 border-[#D89216]/50 bg-[#FEF6E0] px-4 py-2.5 text-center text-sm font-extrabold text-[#7D520A]">
          ✨ {createToast || starToast}
        </div>
      )}
      {syncDelayed && <p role="status" className="text-sm font-bold text-[#68594B]">暂时连不上书架，正在重试更新插画进度。</p>}
      {tab === "create" ? (
        <StorybookCreatorPanel
          childId={child.id} childName={child.display_name} childInterests={child.interests} creating={creating}
          errorMsg={errorMsg} onSubmit={(draft) => void handleGenerateBook(draft)}
        />
      ) : loading && !shelf.length ? (
        <p role="status" className="text-center font-bold text-[#68594B]">正在打开书架…</p>
      ) : loadError && !shelf.length ? (
        <InlineRetryCard message={loadError} onRetry={retry} retryLabel="重新加载书架" />
      ) : shelf.length === 0 ? (
        <section className="flex flex-col items-center gap-4 rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] p-10 text-center">
          <p className="text-lg font-extrabold text-[#2B241E]">书架还是空的，快来编第一本绘本吧！</p>
          <button type="button" onClick={() => setTab("create")} className="rounded-full border-2 border-[#2B241E] bg-[#D96B43] px-6 py-2.5 text-sm font-extrabold text-white">
            去创作新绘本 →
          </button>
        </section>
      ) : (
        <>
          {errorMsg && <div className="rounded-2xl border-2 border-[#D96B43] bg-[#FFF5EE] px-4 py-3 text-sm font-bold text-[#D96B43]">{errorMsg}</div>}
          {activeBook && (
            <StorybookReaderPanel
              childId={child.id} book={activeBook} pageIdx={pageIdx} showChinese={showChinese}
              autoPlaying={narration.autoPlaying} speechMode={narration.mode} speechSpeed={narration.speed}
              speechVoice={narration.voice} vocabWords={vocabWords}
              onSpeechMode={narration.changeMode} onSpeechSpeed={narration.changeSpeed} onSpeechVoice={narration.changeVoice}
              onReadCurrent={narration.readCurrent} fillBusy={filling} onFillMissing={() => void handleFillMissing()}
              repaintBusy={Boolean(repaintingTarget) || filling}
              repaintingPage={repaintingTarget?.bookId === activeBook.id && repaintingTarget.pageNumber === (activeBook.pages[pageIdx]?.page_number ?? activeBook.pages[0]?.page_number)}
              onChangePage={narration.turnPage} finished={finishedIds.includes(activeBook.id)}
              onFinish={() => { narration.stop(); markFinished(activeBook); }} onManualSpeak={narration.stop}
              onToggleChinese={() => { narration.stop(); setShowChinese((v) => !v); }}
              onToggleAutoPlay={narration.toggle} onRepaintCurrentPage={(instruction) => void handleRepaintCurrent(instruction)}
              onOpenEditor={() => { narration.stop(); setEditorOpen(true); }}
              onCreateSequel={() => void handleCreateSequel()} sequelBusy={sequelBusy}
            />
          )}
          <StorybookShelfGrid
            illustratedBooks={illustratedBooks} bedtimeBooks={bedtimeBooks} activeBookId={activeBook?.id ?? null}
            finishedIds={finishedIds}
            onToggleFavorite={(bk) =>
              void handlePatchBook(bk.id, { is_favorite: !bk.is_favorite }).catch((err: unknown) => {
                if (mountedRef.current) {
                  setErrorMsg(err instanceof Error ? err.message : "收藏状态更新失败，请重试");
                }
              })
            }
            onSelectBook={(bk) => {
              narration.stop();
              if (bk.theme.startsWith("bedtime:") && onOpenBedtime) { onOpenBedtime(bk.id); return; }
              setCursor({ id: bk.id, page: 0 });
            }}
            onOpenBedtime={onOpenBedtime && ((bookId) => { narration.stop(); onOpenBedtime(bookId); })}
            onCreateNew={() => { narration.stop(); setTab("create"); }}
            onDeleteBook={(bookId) => void handleDeleteBook(bookId)}
          />
        </>
      )}
      {editorOpen && activeBook && (
        <StorybookEditorModal
          book={activeBook} onClose={() => setEditorOpen(false)}
          onSave={(patch) => handlePatchBook(activeBook.id, patch)}
        />
      )}
    </div>
  );
}
