import { ArrowLeft, ArrowRight, BookOpen, Grid2X2, Headphones, Mic, Play, Square, Star } from "lucide-react";
import { type ReactElement, useState } from "react";
import { readCursorString } from "../services/resumeUi";
import { useChildStars } from "../services/useChildStars";
import { useVocabWallResume } from "../services/useVocabWallResume";
import { useVocabWallState } from "../services/useVocabWallState";
import { countDueVocabWords, filterVocabWords } from "../services/vocabWallFilter";
import { listeningGroup } from "../services/vocabQuiz";
import { playTapPop } from "../speech/soundEffects";
import type { ChildProfile, ChildStarSummary, ResumeCursor } from "../types/api";
import { CelebrationBurst } from "../visualizers/CelebrationBurst";
import { InlineRetryCard } from "../visualizers/InlineRetryCard";
import { VocabBrowseGrid, VocabFilterBar } from "../visualizers/VocabBrowseGrid";
import { VocabListenQuizPanel } from "../visualizers/VocabListenQuizPanel";
import { VocabDetailModal } from "../visualizers/english/VocabDetailModal";
import { VocabMemoryMatch } from "../visualizers/english/VocabMemoryMatch";
import { VocabSpeakQuiz } from "../visualizers/english/VocabSpeakQuiz";
import { VocabPicture } from "../visualizers/english/VocabPicture";
import { TokenIllustration } from "../visualizers/SvgIcons";

interface Props {
  child: ChildProfile;
  initialCursor?: ResumeCursor;
  starSummary?: ChildStarSummary | null;
  onBack: () => void;
  onStartEnglishQuiz?: () => void;
}

const modes = [
  { id: "browse", label: "点读", Icon: BookOpen },
  { id: "listen", label: "听音找卡", Icon: Headphones },
  { id: "speak", label: "跟读", Icon: Mic },
  { id: "memory", label: "配对", Icon: Grid2X2 },
] as const;

export function VocabWallView({
  child, initialCursor, starSummary, onBack, onStartEnglishQuiz,
}: Props): ReactElement {
  const starState = useChildStars(child.id, starSummary);
  const [mode, setMode] = useState<typeof modes[number]["id"]>(() =>
    readCursorString(initialCursor, "tab") === "quiz" ? "listen" : "browse",
  );
  const [detailItemId, setDetailItemId] = useState<string | null>(null);
  const [onlyUnmastered, setOnlyUnmastered] = useState(false);
  const [onlyDueReview, setOnlyDueReview] = useState(false);
  const [onlyCvc, setOnlyCvc] = useState(false);

  const wall = useVocabWallState(child.id, (word) =>
    starState.recordClientStar("vocab_wall", `单词墙英语练习·${word}`),
  );
  const { activeCat, activeStage, setFilters, keepSelection } = useVocabWallResume(
    child.id, initialCursor, wall.resetListening,
  );
  const filters = { activeCat, activeStage, onlyUnmastered, onlyDueReview, onlyCvc };
  const filtered = filterVocabWords(wall.words, filters);
  const dueCount = countDueVocabWords(filterVocabWords(wall.words, { ...filters, onlyDueReview: false }));
  const practiced = filtered.filter(w => w.practiced_count > 0).length;
  const detailItem = detailItemId && wall.words.find(w => w.id === detailItemId);
  const resetFilters = () => {
    if (activeCat === "all" && activeStage === "ALL") wall.resetListening();
    setFilters("all", "ALL");
    setOnlyUnmastered(false);
    setOnlyDueReview(false);
    setOnlyCvc(false);
  };
  const nextCount = listeningGroup(filtered, wall.nextId).items.length;
  const { playing, finished } = wall;
  const quizProps = { pool: filtered, onResetFilters: resetFilters };
  const quizKey = `${activeCat}:${activeStage}:${onlyUnmastered}:${onlyDueReview}:${onlyCvc}`;

  return (
    <div className="mx-auto flex min-h-screen [@media(max-height:680px)]:gap-2 max-w-5xl flex-col gap-3 px-3 pb-10 pt-3 sm:gap-4 sm:px-8 sm:pt-5">
      <CelebrationBurst burstKey={starState.burstKey} />
      <header className="flex flex-wrap items-center justify-between gap-2">
        <button type="button" onClick={() => { wall.stopContinuousListen(); onBack(); }}
          className="inline-flex min-h-11 items-center gap-1 rounded-full border border-[#D9CFBC] bg-[#FFFDF8] px-3 text-sm font-bold">
          <ArrowLeft className="size-4" /> 工坊
        </button>
        <div className="flex items-center gap-2">
          {onStartEnglishQuiz && (
            <button type="button" onClick={() => { wall.stopContinuousListen(); onStartEnglishQuiz(); }}
              className="inline-flex min-h-11 items-center gap-1 rounded-xl px-1 text-sm font-bold text-[#226247]">
              英语闯关 <ArrowRight className="size-4" />
            </button>
          )}
          <span aria-label={`星罐 ${starState.availableStars} 颗，本次获得 ${starState.sessionStars} 颗`} className="inline-flex min-h-11 flex-wrap items-center gap-1 rounded-full border border-[#E9C57B] bg-[#FFF3CD] px-3 text-sm font-extrabold text-[#74490A]">
            <Star className="size-4 fill-[#F2B536] text-[#AB680D]" />
            {starState.availableStars}{starState.sessionStars > 0 && <span className="text-xs">本次 +{starState.sessionStars}</span>}
          </span>
        </div>
      </header>

      <section className="rounded-[1.75rem] bg-gradient-to-br from-[#D4EBDD] to-[#FCEDCA] p-2 sm:p-3">
        <div className="flex items-center gap-3 px-2 pb-2 [@media(max-height:680px)]:sr-only">
          <TokenIllustration iconKey="duck" size={64} />
          <div className="min-w-0 [overflow-wrap:anywhere]">
            <h1 className="text-xl font-extrabold sm:text-2xl">有声单词墙</h1>
            <p className="mt-0.5 text-sm font-semibold text-[#435B49]">{child.display_name}，选个喜欢的玩法吧</p>
          </div>
        </div>
        <nav aria-label="单词玩法" className="grid grid-cols-4 gap-1 rounded-3xl bg-[#FFFDF8] p-1 sm:gap-2">
          {modes.map(({ id, label, Icon }) => (
            <button key={id} type="button" aria-pressed={mode === id}
              onClick={() => {
                if (id === mode) return;
                playTapPop();
                wall.stopContinuousListen();
                keepSelection();
                setMode(id);
              }}
              className={`flex min-h-16 flex-col items-center justify-center gap-1 rounded-[1.25rem] text-sm font-extrabold sm:min-h-14 sm:flex-row sm:gap-2 sm:text-base ${mode === id
                ? "bg-[#28654C] text-white shadow-sm" : "text-[#584939] hover:bg-[#F8F2E6]"}`}>
              <Icon className="size-5" /> {label}
            </button>
          ))}
        </nav>
      </section>

      {starState.cappedNote && <p role="status" className="text-center text-sm font-bold text-[#7D520A]">{starState.cappedNote}</p>}
      <VocabFilterBar key={mode} {...filters} dueCount={dueCount}
        onSelectCat={cat => setFilters(cat, activeStage)} onSelectStage={stage => setFilters(activeCat, stage)}
        onToggleUnmastered={checked => { keepSelection(); wall.resetListening(); setOnlyUnmastered(checked); }}
        onToggleDueReview={checked => { keepSelection(); wall.resetListening(); setOnlyDueReview(checked); }}
        onToggleCvc={checked => { keepSelection(); wall.resetListening(); setOnlyCvc(checked); }}
        onReset={resetFilters}
      />
      {wall.listenNotice && <p role="status" className="text-center text-sm font-bold text-[#80511A]">{wall.listenNotice}</p>}
      <div className="contents" onClickCapture={keepSelection}>
        {wall.loadError ? (
          <InlineRetryCard message={wall.loadError} onRetry={wall.retryLoad} retryLabel="重新加载图画词典" />
        ) : !wall.loaded ? (
          <p role="status" className="text-center font-bold">正在准备图卡…</p>
        ) : mode === "listen" ? (
          <VocabListenQuizPanel key={quizKey} {...quizProps} onSolvedWord={wall.handleQuizSolved} onWrongPick={wall.handleQuizWrong} onRest={onBack} />
        ) : mode === "speak" ? (
          <VocabSpeakQuiz key={quizKey} {...quizProps} onSolvedWord={wall.handleQuizSolved} onRest={onBack} />
        ) : mode === "memory" ? (
          <VocabMemoryMatch key={quizKey} {...quizProps}
            onCompleteRound={matchedWords => void wall.completeMatch(matchedWords, () =>
              starState.recordClientStar("vocab_wall", "单词墙听音翻牌配对通关"),
            )}
          />
        ) : (
          <>
            {filtered.length > 0 && (
              <div className="sticky top-[env(safe-area-inset-top,0px)] z-10 -mt-2 flex min-h-16 items-center justify-between gap-2 rounded-3xl border border-[#E8DCC7] bg-[#FFFDF8] px-3 py-2 shadow-sm">
                {playing ? (
                  <span className="flex min-w-0 items-center gap-2 font-extrabold text-[#225C3E]">
                    <VocabPicture item={playing.item} size={44} />
                    <span className="min-w-0 [overflow-wrap:anywhere]">{playing.item.word}
                      <span className="block text-xs font-bold">第 {playing.index + 1} / {playing.total} 张</span>
                    </span>
                  </span>
                ) : (
                  <span role="status" className="text-sm font-extrabold">
                    {finished ? `听完 ${finished} 张啦，歇一歇` : "点图听发音"}
                    <span className="block text-xs font-semibold text-[#68594B]">这组练过 {practiced} / {filtered.length} 张</span>
                  </span>
                )}
                <button type="button" onClick={() => { playTapPop(); void wall.toggleAutoListen(filtered); }}
                  className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-4 text-sm font-extrabold ${playing ? "bg-[#28654C] text-white" : "bg-[#F8D479] text-[#573B0B]"}`}>
                  {playing ? <><Square className="size-4 fill-current" /> 停止连播</>
                    : <><Play className="size-4 fill-current" />{wall.nextId ? "接着听" : finished ? "从头听" : "连播"} {nextCount} 张</>}
                </button>
              </div>
            )}
            <VocabBrowseGrid items={filtered} speakingId={wall.speakingId} onReset={resetFilters}
              onTapWord={item => void wall.handleTapWord(item)}
              onOpenDetail={item => { wall.stopContinuousListen(); setDetailItemId(item.id); }} />
          </>
        )}
      </div>
      {detailItem && (
        <VocabDetailModal item={detailItem}
          onClose={() => { wall.stopContinuousListen(); setDetailItemId(null); }}
          onPlayWord={item => void wall.handleTapWord(item)}
          onPracticeSpeak={(item, attempt) => wall.handleQuizSolved(item, attempt === 1, attempt)}
        />
      )}
    </div>
  );
}
