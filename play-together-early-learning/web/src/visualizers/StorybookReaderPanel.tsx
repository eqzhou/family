import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Loader2,
  RefreshCw,
  SlidersHorizontal,
  Volume2,
} from "lucide-react";
import { type ReactElement, type TouchEvent, useEffect, useRef, useState } from "react";
import { speakText } from "../speech/speechBridge";
import type { IllustratedStorybook } from "../types/api";
import { describePartialReason, sanitizeRepaintInstruction, speechSpeedValue, type StorybookSpeechMode, type StorybookSpeechSpeed } from "../services/storybookUi";
import { StorybookReaderControls } from "./StorybookReaderControls";
import { StorybookPrintPreview } from "./StorybookPrintPreview";

interface Props {
  book: IllustratedStorybook;
  pageIdx: number;
  showChinese: boolean;
  autoPlaying: boolean;
  repaintBusy: boolean;
  repaintingPage: boolean;
  onChangePage: (idx: number) => void;
  finished: boolean;
  onFinish: () => void;
  onManualSpeak?: () => void;
  onToggleChinese: () => void;
  onToggleAutoPlay: () => void;
  onRepaintCurrentPage: (instruction?: string) => void;
  speechMode: StorybookSpeechMode;
  speechSpeed: StorybookSpeechSpeed;
  onSpeechMode: (mode: StorybookSpeechMode) => void;
  onSpeechSpeed: (speed: StorybookSpeechSpeed) => void;
  onReadCurrent: () => void;
  fillBusy: boolean;
  onFillMissing: () => void;
}

export function StorybookReaderPanel({
  book,
  pageIdx,
  showChinese,
  autoPlaying,
  repaintBusy,
  repaintingPage,
  onChangePage,
  finished,
  onFinish,
  onManualSpeak,
  onToggleChinese,
  onToggleAutoPlay,
  onRepaintCurrentPage,
  speechMode, speechSpeed, onSpeechMode, onSpeechSpeed, onReadCurrent, fillBusy, onFillMissing,
}: Props): ReactElement {
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const [instruction, setInstruction] = useState("");
  const [showRepaintPrompt, setShowRepaintPrompt] = useState(false);
  const [printOpen, setPrintOpen] = useState(false);
  useEffect(() => {
    setInstruction("");
    setShowRepaintPrompt(false);
  }, [book.id, pageIdx]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (printOpen) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "ArrowLeft" && pageIdx > 0) onChangePage(pageIdx - 1);
      else if (e.key === "ArrowRight" && pageIdx < book.pages.length - 1) onChangePage(pageIdx + 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [printOpen, pageIdx, book.pages.length, onChangePage]);
  const currentPage = book.pages[pageIdx] ?? book.pages[0];
  if (!currentPage) return <div />;

  const paintedCount = book.pages.filter((p) => Boolean(p.image_url)).length;
  const isPainting = book.status === "illustrating";
  const firstMissing = book.pages.findIndex((page) => !page.image_url);
  const otherRepaint = repaintBusy && !repaintingPage;

  const goToPage = (targetIdx: number) => {
    const clamped = Math.max(0, Math.min(book.pages.length - 1, targetIdx));
    if (clamped === pageIdx) return;
    onChangePage(clamped);
  };

  const handleTouchStart = (e: TouchEvent<HTMLDivElement>) => {
    const t = e.touches[0];
    touchStartRef.current = t ? { x: t.clientX, y: t.clientY } : null;
  };

  const handleTouchEnd = (e: TouchEvent<HTMLDivElement>) => {
    if (!touchStartRef.current) return;
    const t = e.changedTouches[0];
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!t) return;
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.3) {
      goToPage(dx < 0 ? pageIdx + 1 : pageIdx - 1);
    }
  };

  return (
    <section
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className="paper-card flex flex-col gap-5 rounded-3xl p-5 sm:p-7"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2B241E]/10 pb-3">
        <div>
          <h1 className="text-xl font-extrabold text-[#2B241E] sm:text-2xl">{book.title_zh}</h1>
          <p className="text-sm font-bold text-[#68594B]">{book.title_en}</p>
          {book.split_reason_zh && (
            <p className="mt-1 text-xs font-semibold text-[#388660]">
              智能分镜（共 {book.pages.length} 页）：{book.split_reason_zh}
            </p>
          )}
        </div>
        <StorybookReaderControls mode={speechMode} speed={speechSpeed} showChinese={showChinese}
          autoPlaying={autoPlaying} onMode={onSpeechMode} onSpeed={onSpeechSpeed}
          onToggleChinese={onToggleChinese} onToggleAutoPlay={onToggleAutoPlay}
          onPrint={() => { onManualSpeak?.(); setPrintOpen(true); }} />
      </div>
      {printOpen && <StorybookPrintPreview book={book} onClose={() => setPrintOpen(false)} />}

      {isPainting && (
        <div className="flex items-center justify-between gap-3 rounded-2xl bg-[#FEF6E0] px-4 py-2.5 text-xs font-extrabold text-[#2B241E]">
          <span role="status" className="inline-flex items-center gap-2">
            <Loader2 className="h-4 w-4 animate-spin text-[#D96B43]" />
            已画好 {paintedCount} / {book.pages.length} 页，现在就可以翻页听故事。
          </span>
        </div>
      )}

      {!isPainting && (book.status === "partial" || firstMissing >= 0) && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#FEF6E0] px-4 py-2.5 text-sm font-bold text-[#2B241E]">
          <span>{describePartialReason(book) || "部分页面尚未画完"}。还有 {book.pages.length - paintedCount} 页待补画，故事可以照常阅读。</span>
          <button type="button" disabled={fillBusy || repaintBusy} onClick={onFillMissing} className="rounded-xl border bg-white px-3 py-2 disabled:opacity-50">{fillBusy ? "正在启动补画…" : "一键补画全部缺页"}</button>
          {firstMissing >= 0 && pageIdx !== firstMissing && (
            <button type="button" onClick={() => goToPage(firstMissing)} className="underline">
              去第 {book.pages[firstMissing].page_number} 页补画
            </button>
          )}
        </div>
      )}
      {!isPainting && showRepaintPrompt && (
        <div className="animate-pop flex flex-wrap items-center gap-2 rounded-2xl border border-[#2B241E]/15 bg-[#FAF6EE] p-3">
          <label className="flex min-w-[200px] flex-1 flex-col gap-1 text-xs font-bold text-[#68594B]">
            本页重绘微调指令（可选，最多 300 字）
            <input
              aria-label="本页重绘微调指令"
              maxLength={300}
              value={instruction}
              onChange={(event) => setInstruction(event.target.value)}
              placeholder="例如：把小恐龙涂成天蓝色，背景加上彩虹"
              className="paper-input rounded-xl px-3 py-2 text-sm font-semibold outline-none"
            />
          </label>
          <button
            type="button"
            disabled={repaintBusy}
            onClick={() => onRepaintCurrentPage(sanitizeRepaintInstruction(instruction))}
            className="tactile-btn self-end rounded-xl border-[#2B241E] bg-[#F6D58E] px-4 py-2 text-xs font-extrabold text-[#2B241E] disabled:opacity-50"
          >
            {repaintingPage ? "重绘中…" : "按指令重绘"}
          </button>
        </div>
      )}

      <div
        key={`spread-${book.id}-${currentPage.page_number}`}
        className="animate-pop grid grid-cols-1 items-center gap-6 md:grid-cols-2"
      >
        <div className="relative overflow-hidden rounded-2xl border-2 border-[#2B241E]/18 bg-[#FAF6EE] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.5)]">
          {currentPage.image_url ? (
            <>
              <img
                src={currentPage.image_url}
                alt={currentPage.english_text}
                className={`aspect-square w-full object-cover transition ${
                  repaintingPage ? "opacity-55 blur-[1px]" : ""
                }`}
              />
              {!isPainting && (
                <div className="absolute right-2.5 top-2.5 flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-expanded={showRepaintPrompt}
                    onClick={() => setShowRepaintPrompt((v) => !v)}
                    className="inline-flex items-center gap-1 rounded-full border border-[#2B241E]/25 bg-white/92 px-2.5 py-1 text-[11px] font-extrabold text-[#43372C] shadow-xs backdrop-blur-xs transition hover:bg-[#FAF6EE]"
                  >
                    <SlidersHorizontal className="h-3 w-3" /> 微调
                  </button>
                  <button
                    type="button"
                    disabled={repaintBusy}
                    onClick={() => onRepaintCurrentPage(sanitizeRepaintInstruction(instruction))}
                    className="inline-flex items-center gap-1 rounded-full border border-[#2B241E]/30 bg-white/92 px-2.5 py-1 text-[11px] font-extrabold text-[#2B241E] shadow-xs backdrop-blur-xs transition hover:bg-[#F6D58E] disabled:opacity-60"
                  >
                    <RefreshCw className={`h-3 w-3 ${repaintingPage ? "animate-spin" : ""}`} />
                    {repaintingPage ? "重绘中…" : otherRepaint ? "正在绘制其他页" : "重绘此页"}
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="flex aspect-square flex-col items-center justify-center gap-3 p-6 text-center">
              {isPainting || repaintingPage ? (
                <>
                  <Loader2 className="h-9 w-9 animate-spin text-[#D96B43]" />
                  <p className="text-sm font-extrabold text-[#68594B]">
                    正在绘制第 {currentPage.page_number} 页水彩原画...
                  </p>
                </>
              ) : (
                <button
                  type="button"
                  disabled={repaintBusy}
                  onClick={() => onRepaintCurrentPage(sanitizeRepaintInstruction(instruction))}
                  className="disabled:opacity-60 inline-flex items-center gap-2 rounded-full border-2 border-[#2B241E] bg-[#F6D58E] px-4 py-2 text-xs font-extrabold"
                >
                  <RefreshCw className="h-4 w-4" /> {otherRepaint ? "正在绘制其他页" : "补画本页水彩插画"}
                </button>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-col justify-between gap-5">
          <div className="flex items-center justify-between text-xs font-extrabold text-[#68594B]">
            <span className="inline-flex items-center gap-1">
              <BookOpen className="h-4 w-4" /> 第 {currentPage.page_number} 页 / 共{" "}
              {book.pages.length} 页
            </span>
            <span>点任意单词慢读 · 支持左右滑动翻页</span>
          </div>

          <div className="flex flex-wrap gap-1.5 text-xl font-extrabold leading-relaxed text-[#2B241E] sm:text-2xl">
            {currentPage.english_text.trim().split(/\s+/).map((tok, i) => {
              const spokenWord = tok.replace(/^[^a-zA-Z]+|[^a-zA-Z]+$/g, "");
              const highlighted = currentPage.highlight_words.includes(spokenWord.toLowerCase());
              return (
                <button
                  key={i}
                  type="button"
                  onClick={() => {
                    onManualSpeak?.();
                    void speakText(spokenWord || tok, "en-US", { speed: speechSpeedValue(speechSpeed) });
                  }}
                  className={`rounded-xl px-2 py-0.5 transition hover:bg-[#F6D58E] ${
                    highlighted ? "bg-[#F6D58E]/75 underline decoration-2" : ""
                  }`}
                >
                  {tok}
                </button>
              );
            })}
          </div>

          {showChinese && (
            <p className="rounded-2xl bg-[#FAF6EE] px-4 py-3.5 text-base font-semibold leading-7 text-[#43372C]">
              {currentPage.chinese_caption}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onReadCurrent();
                }}
                className="tactile-btn inline-flex items-center gap-1.5 rounded-full border-[#2B241E] bg-[#F6D58E] px-4 py-2 text-sm font-extrabold"
              >
                <Volume2 className="h-4 w-4" /> 朗读本页
              </button>
              {showChinese && (
                <button
                  type="button"
                  onClick={() => {
                    onManualSpeak?.();
                    void speakText(currentPage.chinese_caption, "zh-CN", { style: "story_zh", speed: speechSpeedValue(speechSpeed) });
                  }}
                  className="tactile-btn inline-flex items-center gap-1.5 rounded-full border-[#2B241E]/30 bg-[#FFFDF8] px-4 py-2 text-sm font-extrabold text-[#2B241E] hover:bg-[#FFF9EB]"
                >
                  <Volume2 className="h-4 w-4 text-[#D96B43]" /> 朗读中文
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={pageIdx === 0}
                onClick={() => goToPage(pageIdx - 1)}
                className="inline-flex items-center gap-1 rounded-full border-2 border-[#2B241E] bg-[#FFFDF8] px-4 py-2 text-sm font-extrabold disabled:opacity-35"
              >
                <ChevronLeft className="h-4 w-4" /> 上一页
              </button>
              <button
                type="button"
                disabled={pageIdx === book.pages.length - 1 && finished}
                onClick={() => pageIdx === book.pages.length - 1 ? onFinish() : goToPage(pageIdx + 1)}
                className="inline-flex items-center gap-1 rounded-full border-2 border-[#2B241E] bg-[#2B241E] px-5 py-2 text-sm font-extrabold text-white disabled:opacity-35"
              >
                {pageIdx === book.pages.length - 1
                  ? (finished ? "已读完" : "我读完了")
                  : <>下一页 <ChevronRight className="h-4 w-4" /></>}
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2 border-t border-[#2B241E]/10 pt-3">
        {book.pages.map((p, idx) => {
          const active = idx === pageIdx;
          return (
            <button
              key={p.page_number}
              type="button"
              aria-label={`第 ${p.page_number} 页${!p.image_url && !isPainting ? "，待补画" : ""}`}
              aria-current={active ? "page" : undefined}
              onClick={() => goToPage(idx)}
              className={`flex h-9 min-w-9 items-center justify-center rounded-full border px-2 text-xs font-extrabold transition ${
                active
                  ? "scale-105 border-[#2B241E] bg-[#D96B43] text-white shadow-xs"
                  : p.image_url
                    ? "border-[#2B241E]/25 bg-[#EBF7F0] text-[#2B241E] hover:bg-[#DDF2E5]"
                    : "border-dashed border-[#2B241E]/25 bg-[#FAF6EE] text-[#68594B] hover:bg-[#F3EAD8]"
              }`}
            >
              {p.page_number}
            </button>
          );
        })}
      </div>
    </section>
  );
}
