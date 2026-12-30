import { Sparkles, Volume2 } from "lucide-react";
import { type ReactElement, useEffect, useRef, useState } from "react";
import { buildVocabQuizRound, type VocabQuizRound } from "../services/vocabQuiz";
import { speakSequence, speakText, stopSpeaking } from "../speech/speechBridge";
import { playGentleNudge, playSuccessChime, playTapPop } from "../speech/soundEffects";
import type { VocabWallItem } from "../types/api";
import { VocabPicture } from "./english/VocabPicture";

interface Props {
  pool: VocabWallItem[];
  onSolvedWord: (word: VocabWallItem, firstTry: boolean, attemptNumber: number) => void;
  onWrongPick?: (target: VocabWallItem, picked: VocabWallItem, attemptNumber: number) => void;
  onResetFilters: () => void;
  onRest: () => void;
}

export function VocabListenQuizPanel({
  pool,
  onSolvedWord,
  onWrongPick,
  onResetFilters, onRest,
}: Props): ReactElement {
  const [answers, setAnswers] = useState<VocabWallItem[]>([]);
  const found = answers.length;
  const [streak, setStreak] = useState(0);
  const [round, setRound] = useState<VocabQuizRound | null>(() => buildVocabQuizRound(pool));
  const [solved, setSolved] = useState(false);
  const [missedIds, setMissedIds] = useState<string[]>([]);
  const [hintText, setHintText] = useState("");
  const playTokenRef = useRef(0);
  const speakTarget = (target: VocabWallItem) => {
    const token = ++playTokenRef.current;
    if (!solved) setHintText("");
    void speakSequence([{ text: `Find: ${target.word}!`, lang: "en-US" }]).then((ok) => {
      if (!ok && !solved && token === playTokenRef.current) {
        setHintText(`再听一次，找找 ${target.word}`);
      }
    });
  };

  useEffect(() => {
    if (round) speakTarget(round.target);
    return () => {
      playTokenRef.current += 1;
      stopSpeaking();
    };
  }, [round]);

  if (!round || (!solved && pool.length < 2)) {
    return (
      <section className="paper-card flex flex-col items-center gap-4 rounded-3xl p-8 text-center">
        <p className="text-base font-extrabold text-[#2B241E]">
          听音找卡需要两张不同的图。换一组看看吧！
        </p>
        <button
          type="button"
          onClick={onResetFilters}
          className="rounded-full border-2 border-[#2B241E] bg-[#F6D58E] px-6 py-2.5 text-sm font-extrabold text-[#2B241E]"
        >
          用全部图卡玩
        </button>
      </section>
    );
  }

  const finished = found >= 5;
  const handlePick = (item: VocabWallItem) => {
    if (solved || missedIds.includes(item.id)) return;
    playTokenRef.current += 1;
    const attemptNumber = missedIds.length + 1;
    if (item.id === round.target.id) {
      const firstTry = missedIds.length === 0;
      playSuccessChime();
      setSolved(true);
      setAnswers(prev => [...prev, item]);
      const nextStreak = firstTry ? streak + 1 : 0;
      setStreak(nextStreak);
      setHintText(firstTry ? `找对啦！${item.word}（${item.phonics_sound}）` : `找到啦！${item.word}`);
      onSolvedWord(item, firstTry, attemptNumber);
      void speakText(`Awesome! ${item.word}!`, "en-US");
    } else {
      playGentleNudge();
      setMissedIds((prev) => [...prev, item.id]);
      setStreak(0);
      setHintText(`这张是 ${item.word}，再竖起小耳朵听一遍目标词吧！`);
      onWrongPick?.(round.target, item, attemptNumber);
      void speakSequence([
        { text: item.word, lang: "en-US" },
        { text: `Listen again: ${round.target.word}!`, lang: "en-US" },
      ]);
    }
  };

  const handleNextRound = () => {
    playTapPop();
    if (finished) {
      setAnswers([]);
      setStreak(0);
    }
    const next = buildVocabQuizRound(pool, {
      previousTargetId: round.target.id,
      foundIds: finished ? [] : answers.map(answer => answer.id),
      firstTryStreak: finished ? 0 : streak,
    });
    setRound(next);
    setSolved(false);
    setMissedIds([]);
    setHintText("");
  };

  if (finished) {
    return (
      <section className="paper-card flex flex-col items-center gap-3 rounded-3xl p-3 text-center sm:p-6">
        <h2 role="status" className="text-lg font-extrabold text-[#225C3E]">找到 5 张啦！</h2>
        <div role="progressbar" aria-label="本组已找到" aria-valuenow={5} aria-valuemin={0} aria-valuemax={5}
          className="h-1.5 w-32 rounded-full bg-[#347751]" />
        <p className="text-sm font-semibold text-[#68594B]">点图再听听，或者让眼睛歇一歇。</p>
        <div className="grid w-full max-w-lg grid-cols-5 gap-1">
          {answers.map((item, i) => (
            <button type="button" key={i} aria-label={`再听 ${item.word}`} onClick={() => void speakText(item.word, "en-US")}
              className="flex min-h-12 min-w-0 flex-col items-center gap-1 rounded-2xl bg-[#FAF5EB] p-1 text-xs font-bold sm:text-sm">
              <VocabPicture item={item} size={56} />
              <span className="max-w-full [overflow-wrap:anywhere]">{item.word}</span>
            </button>
          ))}
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          <button type="button" onClick={onRest} className="min-h-12 rounded-full bg-[#28654C] px-5 font-bold text-white">
            休息一下
          </button>
          <button type="button" onClick={pool.length < 2 ? onResetFilters : handleNextRound}
            className="min-h-12 rounded-full bg-[#F3EAD8] px-5 font-bold text-[#68594B]">
            {pool.length < 2 ? "看看其他图卡" : "再玩 5 张"}
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="paper-card flex flex-col items-center gap-3 rounded-3xl p-3 sm:gap-5 sm:p-7">
      <div className="flex w-full max-w-2xl flex-wrap items-center justify-between gap-2">
        <button type="button" onClick={() => speakTarget(round.target)}
          className="inline-flex min-h-12 items-center gap-2 rounded-full bg-[#F8D479] px-5 text-base font-extrabold text-[#573B0B]">
          <Volume2 className="size-5" /> 再听一遍
        </button>
        <span role="progressbar" aria-label="本组已找到" aria-valuemin={0} aria-valuemax={5} aria-valuenow={found}
          className="flex items-center gap-1 text-sm font-bold text-[#28654C]">
          {[1, 2, 3, 4, 5].map(n => <span key={n} className={`size-2.5 rounded-full ${n <= found ? "bg-[#347751]" : "bg-[#DFE7D9]"}`} />)}
          <span className="ml-1">{found} / 5</span>
        </span>
      </div>

      <p role="status" className="min-h-6 [overflow-wrap:anywhere] text-center text-sm font-extrabold text-[#225C3E]">
        {hintText || "刚才听到了什么？点一点图。"}
      </p>

      <div
        className={`grid w-full max-w-2xl gap-2 sm:gap-3.5 ${
          round.choices.length === 4 ? "grid-cols-2 sm:grid-cols-4 [@media(max-height:680px)]:grid-cols-4" : round.choices.length === 2 ? "grid-cols-2" : "grid-cols-3"
        }`}
      >
        {round.choices.map((card, index) => {
          const isRight = solved && card.id === round.target.id;
          const isMissed = missedIds.includes(card.id);
          return (
            <button
              key={card.id}
              type="button"
              aria-label={solved || isMissed ? card.word : `图画选项 ${index + 1}`}
              disabled={solved || isMissed}
              onClick={() => handlePick(card)}
              className={`flex min-w-0 flex-col items-center justify-between gap-2 rounded-2xl border-2 p-1.5 sm:p-4 text-center [overflow-wrap:anywhere] transition active:scale-95 ${
                isRight
                  ? "scale-105 border-[#388660] bg-[#EBF7F0] ring-4 ring-[#388660]/25"
                  : isMissed
                    ? "border-[#D6C9B5] bg-[#FAF6EE] opacity-45"
                    : "border-[#DFD4C3] bg-[#FFFDF8] motion-safe:hover:-translate-y-1 hover:bg-[#FFF9EB]"
              }`}
            >
              <VocabPicture item={card} size={96} />
              {(solved || isMissed) && (
                <span className="max-w-full text-sm font-extrabold text-[#2B241E] sm:text-base">{card.word}</span>
              )}
            </button>
          );
        })}
      </div>

      {solved && (
        <button type="button" onClick={pool.length < 2 ? onResetFilters : handleNextRound}
          className="inline-flex min-h-12 items-center gap-2 rounded-full bg-[#28654C] px-5 font-bold text-white">
          <Sparkles className="size-4" /> {pool.length < 2 ? "看看其他图卡" : "下一张"}
        </button>
      )}
    </section>
  );
}
