import { ArrowLeft, BookOpen, Grid2X2, Headphones, Mic, Play, Square, Star } from "lucide-react";
import { type ReactElement, useState } from "react";
import { apiClient } from "../services/apiClient";
import { readCursorString } from "../services/resumeUi";
import { useChildStars } from "../services/useChildStars";
import { useVocabWallResume } from "../services/useVocabWallResume";
import { useVocabWallState } from "../services/useVocabWallState";
import { countDueVocabWords, filterVocabWords } from "../services/vocabWallFilter";
import { playTapPop } from "../speech/soundEffects";
import type { ChildProfile, ChildStarSummary, ResumeCursor, VocabWallItem } from "../types/api";
import { CelebrationBurst } from "../visualizers/CelebrationBurst";
import { InlineRetryCard } from "../visualizers/InlineRetryCard";
import { VocabBrowseGrid, VocabFilterBar } from "../visualizers/VocabBrowseGrid";
import { VocabListenQuizPanel } from "../visualizers/VocabListenQuizPanel";
import { VocabDetailModal } from "../visualizers/english/VocabDetailModal";
import { VocabMemoryMatch } from "../visualizers/english/VocabMemoryMatch";
import { VocabSpeakQuiz } from "../visualizers/english/VocabSpeakQuiz";

interface Props {
  child: ChildProfile;
  initialCursor?: ResumeCursor;
  starSummary?: ChildStarSummary | null;
  onBack: () => void;
  onStartEnglishQuiz?: () => void;
}

type WallMode = "browse" | "quiz";
type QuizMode = "listen" | "speak" | "memory";

export function VocabWallView({
  child,
  initialCursor,
  starSummary,
  onBack,
  onStartEnglishQuiz,
}: Props): ReactElement {
  const starState = useChildStars(child.id, starSummary);
  const [wallMode, setWallMode] = useState<WallMode>(() =>
    readCursorString(initialCursor, "tab") === "quiz" ? "quiz" : "browse",
  );
  const [quizMode, setQuizMode] = useState<QuizMode>("listen");
  const [detailItemId, setDetailItemId] = useState<string | null>(null);
  const [onlyUnmastered, setOnlyUnmastered] = useState(false);
  const [onlyDueReview, setOnlyDueReview] = useState(false);
  const [onlyCvc, setOnlyCvc] = useState(false);

  const wall = useVocabWallState(child.id, (word) =>
    starState.recordClientStar("vocab_wall", `单词墙听音找卡·${word}`),
  );
  const { activeCat, activeStage, setActiveCat, setActiveStage } = useVocabWallResume(
    child.id,
    initialCursor,
    wall.stopContinuousListen,
  );

  const dueCount = countDueVocabWords(wall.words);
  const filtered = filterVocabWords(wall.words, {
    activeCat,
    activeStage,
    onlyUnmastered,
    onlyDueReview,
    onlyCvc,
  });
  const practicedTotal = wall.words.filter((w) => w.practiced_count > 0).length;
  const detailItem = detailItemId ? wall.words.find((w) => w.id === detailItemId) ?? null : null;
  const resetFilters = () => {
    setWallMode("browse");
    setActiveCat("all");
    setActiveStage("ALL");
    setOnlyUnmastered(false);
    setOnlyDueReview(false);
    setOnlyCvc(false);
  };

  return (
    <div className="mx-auto flex min-h-screen max-w-5xl flex-col gap-5 px-4 pb-10 pt-3 sm:px-8 sm:pt-5">
      <CelebrationBurst burstKey={starState.burstKey} />

      <header className="sticky top-2 z-20 flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[#2B241E]/12 bg-[#FAF5EB]/92 px-3.5 py-2.5 shadow-[0_6px_20px_-8px_rgba(74,52,30,0.14)] backdrop-blur-md">
        <button
          type="button"
          onClick={() => {
            wall.stopContinuousListen();
            onBack();
          }}
          className="tactile-btn inline-flex items-center gap-1.5 rounded-xl border-[#2B241E]/22 bg-[#FFFDF8] px-3.5 py-1.5 text-sm font-extrabold text-[#2B241E] hover:bg-[#F3EAD8]"
        >
          <ArrowLeft className="h-4 w-4" /> 工坊
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-2xl border-2 border-[#2B241E] bg-[#FAF6EE] p-1 text-xs font-extrabold">
            <button
              type="button"
              aria-pressed={wallMode === "browse"}
              onClick={() => {
                playTapPop();
                setWallMode("browse");
              }}
              className={`inline-flex items-center gap-1 rounded-xl px-3 py-1 transition ${
                wallMode === "browse" ? "bg-[#F6D58E] text-[#2B241E]" : "text-[#68594B]"
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" /> 图卡点读
            </button>
            <button
              type="button"
              aria-pressed={wallMode === "quiz"}
              onClick={() => {
                playTapPop();
                wall.stopContinuousListen();
                setWallMode("quiz");
              }}
              className={`inline-flex items-center gap-1 rounded-xl px-3 py-1 transition ${
                wallMode === "quiz" ? "bg-[#F6D58E] text-[#2B241E]" : "text-[#68594B]"
              }`}
            >
              <Headphones className="h-3.5 w-3.5" /> 听音找卡
            </button>
          </div>

          <div
            key={`star-${starState.burstKey}`}
            className={`inline-flex items-center gap-1.5 rounded-full border-2 border-[#D89216]/45 bg-[#FEF6E0] px-3.5 py-1.5 text-xs font-extrabold text-[#7D520A] sm:text-sm ${
              starState.burstKey > 0 ? "animate-star-bump" : ""
            }`}
          >
            <Star className="h-4 w-4 fill-[#D89216] text-[#D89216]" />
            星罐 {starState.availableStars}
            {starState.sessionStars > 0 ? `（本次 +${starState.sessionStars}）` : ""}
          </div>
        </div>
      </header>

      {starState.cappedNote && (
        <p role="status" className="rounded-2xl bg-[#FEF6E0] px-4 py-2 text-center text-xs font-extrabold text-[#7D520A]">
          {starState.cappedNote}
        </p>
      )}

      <section className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] px-5 py-4">
        <div>
          <h1 className="text-xl font-extrabold text-[#2B241E] sm:text-2xl">
            {child.display_name}的有声图画词典
          </h1>
          <p className="mt-0.5 text-xs font-semibold text-[#68594B] sm:text-sm">
            {wall.loaded
              ? `当前显示 ${filtered.length} / ${wall.words.length} 词 · 已练习 ${practicedTotal} 词`
              : "听一听，找一找"}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {wallMode === "browse" && filtered.length > 0 && (
            <button
              type="button"
              aria-pressed={wall.autoPlaying}
              onClick={() => {
                playTapPop();
                void wall.toggleAutoListen(filtered);
              }}
              className={`inline-flex items-center gap-1.5 rounded-full border-2 border-[#2B241E] px-4 py-2 text-xs font-extrabold transition sm:text-sm ${
                wall.autoPlaying ? "bg-[#D96B43] text-white" : "bg-[#F6D58E] text-[#2B241E]"
              }`}
            >
              {wall.autoPlaying ? <Square className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              {wall.autoPlaying ? "停止连播" : "连播本组磨耳朵"}
            </button>
          )}
          {onStartEnglishQuiz && (
            <button
              type="button"
              onClick={() => {
                wall.stopContinuousListen();
                onStartEnglishQuiz();
              }}
              className="rounded-full border-2 border-[#2B241E] bg-[#388660] px-4 py-2 text-xs font-extrabold text-white shadow-2xs sm:text-sm"
            >
              去英语闯关 →
            </button>
          )}
        </div>
      </section>

      <VocabFilterBar
        activeCat={activeCat}
        activeStage={activeStage}
        onlyUnmastered={onlyUnmastered}
        onlyDueReview={onlyDueReview}
        onlyCvc={onlyCvc}
        dueCount={dueCount}
        onSelectCat={setActiveCat}
        onSelectStage={setActiveStage}
        onToggleUnmastered={(checked) => {
          wall.stopContinuousListen();
          setOnlyUnmastered(checked);
        }}
        onToggleDueReview={(checked) => {
          wall.stopContinuousListen();
          setOnlyDueReview(checked);
        }}
        onToggleCvc={(checked) => {
          wall.stopContinuousListen();
          setOnlyCvc(checked);
        }}
      />

      {wall.listenNotice && (
        <p role="status" className="text-center text-sm font-bold text-[#68594B]">
          {wall.listenNotice}
        </p>
      )}
      {wall.loadError ? (
        <InlineRetryCard
          message={wall.loadError}
          onRetry={wall.retryLoad}
          retryLabel="重新加载图画词典"
        />
      ) : !wall.loaded ? (
        <p role="status" className="text-center font-bold">正在准备图卡…</p>
      ) : wallMode === "quiz" ? (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-center gap-2">
            {(
              [
                { id: "listen", label: "听词找卡", Icon: Headphones },
                { id: "speak", label: "看图开口说", Icon: Mic },
                { id: "memory", label: "听音翻牌配对", Icon: Grid2X2 },
              ] as const
            ).map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                aria-pressed={quizMode === id}
                onClick={() => {
                  playTapPop();
                  setQuizMode(id);
                }}
                className={`inline-flex items-center gap-1.5 rounded-full border-2 border-[#2B241E] px-4 py-1.5 text-xs font-extrabold sm:text-sm ${
                  quizMode === id
                    ? "bg-[#388660] text-white"
                    : "bg-[#FFFDF8] text-[#68594B] hover:bg-[#FFF9EB]"
                }`}
              >
                <Icon className="h-4 w-4" /> {label}
              </button>
            ))}
          </div>
          {quizMode === "listen" ? (
            <VocabListenQuizPanel
              key={`listen:${activeCat}:${activeStage}:${onlyUnmastered}:${onlyDueReview}:${onlyCvc}`}
              pool={filtered}
              onSolvedWord={wall.handleQuizSolved}
              onWrongPick={wall.handleQuizWrong}
              onResetFilters={resetFilters}
            />
          ) : quizMode === "speak" ? (
            <VocabSpeakQuiz
              key={`speak:${activeCat}:${activeStage}:${onlyUnmastered}:${onlyDueReview}:${onlyCvc}`}
              pool={filtered}
              onSolvedWord={wall.handleQuizSolved}
              onResetFilters={resetFilters}
            />
          ) : (
            <VocabMemoryMatch
              key={`memory:${activeCat}:${activeStage}:${onlyUnmastered}:${onlyDueReview}:${onlyCvc}`}
              pool={filtered}
              onCompleteRound={(matchedWords) => {
                matchedWords.forEach((w) => {
                  void apiClient.practiceVocabWord(child.id, w.id).catch(() => undefined);
                });
                starState.recordClientStar("vocab_wall", "单词墙听音翻牌配对通关");
              }}
              onResetFilters={resetFilters}
            />
          )}
        </div>
      ) : (
        <VocabBrowseGrid
          items={filtered}
          speakingId={wall.speakingId}
          onTapWord={(item) => void wall.handleTapWord(item)}
          onOpenDetail={(item: VocabWallItem) => setDetailItemId(item.id)}
        />
      )}

      {detailItem && (
        <VocabDetailModal
          item={detailItem}
          onClose={() => setDetailItemId(null)}
          onPlayWord={(item) => void wall.handleTapWord(item)}
          onPracticeSpeak={(item, matched) => {
            if (matched) wall.handleQuizSolved(item, true, 1);
            else void apiClient.practiceVocabWord(child.id, item.id).catch(() => undefined);
          }}
        />
      )}
    </div>
  );
}
