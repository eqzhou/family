import { BookOpen, ChevronLeft, ChevronRight, Loader2, Volume2 } from "lucide-react";
import { type ReactElement, type TouchEvent, useEffect, useRef, useState } from "react";
import {
  type CuratedNarrationVoice,
  describePartialReason,
  sanitizeRepaintInstruction,
  speechSpeedValue,
  type StorybookSpeechMode,
  type StorybookSpeechSpeed,
} from "../services/storybookUi";
import { speakText } from "../speech/speechBridge";
import type { IllustratedStorybook, VocabWallItem } from "../types/api";
import { StorybookIllustrationPane } from "./StorybookIllustrationPane";
import { StorybookPrintPreview } from "./StorybookPrintPreview";
import { StorybookPromptsBox } from "./StorybookPromptsBox";
import { StorybookReaderControls } from "./StorybookReaderControls";
import { StorybookWordCardModal } from "./StorybookWordCardModal";

interface Props {
  childId: string;
  book: IllustratedStorybook;
  pageIdx: number;
  showChinese: boolean;
  autoPlaying: boolean;
  repaintBusy: boolean;
  repaintingPage: boolean;
  vocabWords: VocabWallItem[];
  onChangePage: (idx: number) => void;
  finished: boolean;
  onFinish: () => void;
  onManualSpeak?: () => void;
  onToggleChinese: () => void;
  onToggleAutoPlay: () => void;
  onRepaintCurrentPage: (instruction?: string) => void;
  speechMode: StorybookSpeechMode;
  speechSpeed: StorybookSpeechSpeed;
  speechVoice: CuratedNarrationVoice;
  onSpeechMode: (mode: StorybookSpeechMode) => void;
  onSpeechSpeed: (speed: StorybookSpeechSpeed) => void;
  onSpeechVoice: (voice: CuratedNarrationVoice) => void;
  onReadCurrent: () => void;
  fillBusy: boolean;
  onFillMissing: () => void;
  onOpenEditor: () => void;
  onCreateSequel: () => void;
  sequelBusy: boolean;
}

export function StorybookReaderPanel(props: Props): ReactElement {
  const { book, pageIdx, showChinese, autoPlaying, repaintBusy, repaintingPage } = props;
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const [instruction, setInstruction] = useState("");
  const [showRepaintPrompt, setShowRepaintPrompt] = useState(false);
  const [printOpen, setPrintOpen] = useState(false);
  const [activeWord, setActiveWord] = useState<string | null>(null);
  useEffect(() => {
    setInstruction("");
    setShowRepaintPrompt(false);
  }, [book.id, pageIdx]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (printOpen || activeWord) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "ArrowLeft" && pageIdx > 0) props.onChangePage(pageIdx - 1);
      else if (e.key === "ArrowRight" && pageIdx < book.pages.length - 1) props.onChangePage(pageIdx + 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [printOpen, activeWord, pageIdx, book.pages.length, props.onChangePage]);

  const currentPage = book.pages[pageIdx] ?? book.pages[0];
  if (!currentPage) return <div />;
  const paintedCount = book.pages.filter((p) => Boolean(p.image_url)).length;
  const isPainting = book.status === "illustrating";
  const firstMissing = book.pages.findIndex((page) => !page.image_url);
  const otherRepaint = repaintBusy && !repaintingPage;
  const vocabMatch = activeWord
    ? props.vocabWords.find((w) => w.word.toLowerCase() === activeWord.toLowerCase()) ?? null
    : null;

  const goToPage = (targetIdx: number) => {
    const clamped = Math.max(0, Math.min(book.pages.length - 1, targetIdx));
    if (clamped !== pageIdx) props.onChangePage(clamped);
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
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.3) goToPage(dx < 0 ? pageIdx + 1 : pageIdx - 1);
  };

  return (
    <section
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className="paper-card flex flex-col gap-5 rounded-3xl p-5 sm:p-7"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2B241E]/10 pb-3">
        <div>
          <h1 className="text-xl font-extrabold text-[#2B241E] sm:text-2xl">
            {book.title_zh}
            {(book.episode_number ?? 1) > 1 && (
              <span className="ml-2 rounded-full bg-[#FEF6E0] px-2.5 py-0.5 text-xs font-extrabold text-[#7D520A]">
                第 {book.episode_number} 集
              </span>
            )}
          </h1>
          <p className="text-sm font-bold text-[#68594B]">{book.title_en}</p>
        </div>
        <StorybookReaderControls
          mode={props.speechMode}
          speed={props.speechSpeed}
          voice={props.speechVoice}
          showChinese={showChinese}
          autoPlaying={autoPlaying}
          onMode={props.onSpeechMode}
          onSpeed={props.onSpeechSpeed}
          onVoice={props.onSpeechVoice}
          onToggleChinese={props.onToggleChinese}
          onToggleAutoPlay={props.onToggleAutoPlay}
          onEdit={props.onOpenEditor}
          onSequel={props.onCreateSequel}
          sequelBusy={props.sequelBusy}
          onPrint={() => {
            props.onManualSpeak?.();
            setPrintOpen(true);
          }}
        />
      </div>
      {printOpen && <StorybookPrintPreview book={book} onClose={() => setPrintOpen(false)} />}
      {activeWord && (
        <StorybookWordCardModal
          childId={props.childId}
          word={activeWord}
          vocabMatch={vocabMatch}
          voice={props.speechVoice}
          onClose={() => setActiveWord(null)}
        />
      )}

      {isPainting && (
        <div className="flex items-center gap-2 rounded-2xl bg-[#FEF6E0] px-4 py-2.5 text-xs font-extrabold text-[#2B241E]">
          <Loader2 className="h-4 w-4 animate-spin text-[#D96B43]" />
          已画好 {paintedCount} / {book.pages.length} 页，现在就可以翻页听故事。
        </div>
      )}
      {!isPainting && (book.status === "partial" || firstMissing >= 0) && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#FEF6E0] px-4 py-2.5 text-sm font-bold">
          <span>{describePartialReason(book) || "部分页面尚未画完"}。还有 {book.pages.length - paintedCount} 页待补画。</span>
          <button type="button" disabled={props.fillBusy || repaintBusy} onClick={props.onFillMissing} className="rounded-xl border bg-white px-3 py-1.5 text-xs disabled:opacity-50">
            {props.fillBusy ? "正在启动补画…" : "一键补画全部缺页"}
          </button>
        </div>
      )}
      {!isPainting && showRepaintPrompt && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#2B241E]/15 bg-[#FAF6EE] p-3">
          <input
            aria-label="本页重绘微调指令"
            maxLength={300}
            value={instruction}
            onChange={(event) => setInstruction(event.target.value)}
            placeholder="例如：把小恐龙涂成天蓝色，背景加上彩虹"
            className="paper-input min-w-[200px] flex-1 rounded-xl px-3 py-2 text-sm font-semibold"
          />
          <button
            type="button"
            disabled={repaintBusy}
            onClick={() => props.onRepaintCurrentPage(sanitizeRepaintInstruction(instruction))}
            className="tactile-btn rounded-xl border-[#2B241E] bg-[#F6D58E] px-4 py-2 text-xs font-extrabold disabled:opacity-50"
          >
            {repaintingPage ? "重绘中…" : "按指令重绘"}
          </button>
        </div>
      )}

      <div key={`spread-${book.id}-${currentPage.page_number}`} className="animate-pop grid grid-cols-1 items-center gap-6 md:grid-cols-2">
        <StorybookIllustrationPane
          book={book}
          page={currentPage}
          isPainting={isPainting}
          repaintBusy={repaintBusy}
          repaintingPage={repaintingPage}
          otherRepaint={otherRepaint}
          showRepaintPrompt={showRepaintPrompt}
          instruction={instruction}
          onTogglePrompt={() => setShowRepaintPrompt((v) => !v)}
          onRepaint={props.onRepaintCurrentPage}
        />

        <div className="flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between text-xs font-extrabold text-[#68594B]">
            <span className="inline-flex items-center gap-1">
              <BookOpen className="h-4 w-4" /> 第 {currentPage.page_number} / {book.pages.length} 页
            </span>
            <span>点高亮词弹词卡 · 左右滑翻页</span>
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
                    props.onManualSpeak?.();
                    if (highlighted && spokenWord) {
                      setActiveWord(spokenWord);
                    } else {
                      void speakText(spokenWord || tok, "en-US", {
                        voice: props.speechVoice,
                        speed: speechSpeedValue(props.speechSpeed),
                      });
                    }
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
            <p className="rounded-2xl bg-[#FAF6EE] px-4 py-3 text-base font-semibold leading-7 text-[#43372C]">
              {currentPage.chinese_caption}
            </p>
          )}

          <StorybookPromptsBox
            parentPromptZh={currentPage.parent_prompt_zh}
            isLastPage={pageIdx === book.pages.length - 1}
            reviewQuestions={book.review_questions}
          />

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={props.onReadCurrent}
              className="tactile-btn inline-flex items-center gap-1.5 rounded-full border-[#2B241E] bg-[#F6D58E] px-4 py-2 text-sm font-extrabold"
            >
              <Volume2 className="h-4 w-4" /> 朗读本页
            </button>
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
                disabled={pageIdx === book.pages.length - 1 && props.finished}
                onClick={() => (pageIdx === book.pages.length - 1 ? props.onFinish() : goToPage(pageIdx + 1))}
                className="inline-flex items-center gap-1 rounded-full border-2 border-[#2B241E] bg-[#2B241E] px-5 py-2 text-sm font-extrabold text-white disabled:opacity-35"
              >
                {pageIdx === book.pages.length - 1 ? (props.finished ? "已读完" : "我读完了") : <>下一页 <ChevronRight className="h-4 w-4" /></>}
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2 border-t border-[#2B241E]/10 pt-3">
        {book.pages.map((p, idx) => (
          <button
            key={p.page_number}
            type="button"
            aria-current={idx === pageIdx ? "page" : undefined}
            onClick={() => goToPage(idx)}
            className={`flex h-8 min-w-8 items-center justify-center rounded-full border px-2 text-xs font-extrabold ${
              idx === pageIdx
                ? "border-[#2B241E] bg-[#D96B43] text-white"
                : p.image_url
                  ? "border-[#2B241E]/25 bg-[#EBF7F0] text-[#2B241E]"
                  : "border-dashed border-[#2B241E]/25 bg-[#FAF6EE] text-[#68594B]"
            }`}
          >
            {p.page_number}
          </button>
        ))}
      </div>
    </section>
  );
}
