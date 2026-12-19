import { Sparkles, Volume2 } from "lucide-react";
import { type ReactElement, useEffect, useRef, useState } from "react";
import { buildVocabQuizRound, type VocabQuizRound } from "../services/vocabQuiz";
import { speakSequence, speakText, stopSpeaking } from "../speech/speechBridge";
import { playGentleNudge, playSuccessChime, playTapPop } from "../speech/soundEffects";
import type { VocabWallItem } from "../types/api";
import { TokenIllustration } from "./SvgIcons";

interface Props {
  pool: VocabWallItem[];
  onSolvedWord: (word: VocabWallItem, firstTry: boolean, attemptNumber: number) => void;
  onWrongPick?: (target: VocabWallItem, picked: VocabWallItem, attemptNumber: number) => void;
  onResetFilters: () => void;
}

export function VocabListenQuizPanel({
  pool,
  onSolvedWord,
  onWrongPick,
  onResetFilters,
}: Props): ReactElement {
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
        setHintText(`点喇叭再听一次：${target.word}`);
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
          查看全部分类词卡 →
        </button>
      </section>
    );
  }

  const handlePick = (item: VocabWallItem) => {
    if (solved || missedIds.includes(item.id)) return;
    playTokenRef.current += 1;
    const attemptNumber = missedIds.length + 1;
    if (item.id === round.target.id) {
      const firstTry = missedIds.length === 0;
      playSuccessChime();
      setSolved(true);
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
    const next = buildVocabQuizRound(pool, {
      previousTargetId: round.target.id,
      firstTryStreak: streak,
    });
    setRound(next);
    setSolved(false);
    setMissedIds([]);
    setHintText("");
  };

  return (
    <section className="paper-card flex flex-col items-center gap-5 rounded-3xl p-5 sm:p-7">
      <div className="flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => speakTarget(round.target)}
          className="tactile-btn inline-flex items-center gap-2.5 rounded-full border-2 border-[#2B241E] bg-[#F6D58E] px-7 py-3.5 text-lg font-extrabold text-[#2B241E]"
        >
          <Volume2 className="h-6 w-6" /> 听发音，找图卡
        </button>
        {streak >= 2 && (
          <span className="rounded-full bg-[#DDF2E5] px-3 py-1 text-xs font-extrabold text-[#225C3E]">
            连续 {streak} 次听准
          </span>
        )}
      </div>

      <p role="status" className="min-h-6 text-center text-sm font-extrabold text-[#225C3E]">
        {hintText || "听一听刚才读的是哪张水彩图卡？"}
      </p>

      {solved && (() => {
        const liveTarget = pool.find((w) => w.id === round.target.id) ?? round.target;
        const dots = Math.min(3, Math.max(0, liveTarget.streak ?? 0));
        return liveTarget.mastery_level < 3 ? (
          <div className="inline-flex items-center gap-2 rounded-full bg-[#FAF6EE] px-3.5 py-1 text-xs font-extrabold text-[#68594B]">
            <span>连对进度</span>
            <span className="flex items-center gap-1" aria-label={`连对进度 ${dots}/3`}>
              {[1, 2, 3].map((dot) => (
                <span
                  key={dot}
                  className={`h-2 w-2 rounded-full ${dot <= dots ? "bg-[#388660]" : "bg-[#2B241E]/18"}`}
                />
              ))}
            </span>
            <span>{dots}/3 升星</span>
          </div>
        ) : (
          <span className="rounded-full bg-[#DDF2E5] px-3 py-1 text-xs font-extrabold text-[#225C3E]">
            已满 3 星掌握
          </span>
        );
      })()}

      <div
        className={`grid w-full max-w-2xl gap-3.5 ${
          round.choices.length === 4 ? "grid-cols-2 sm:grid-cols-4" : round.choices.length === 2 ? "grid-cols-2" : "grid-cols-3"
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
              className={`flex min-w-0 flex-col items-center justify-between gap-2.5 rounded-3xl border-2 p-1.5 sm:p-4 text-center [overflow-wrap:anywhere] [&>img]:max-w-full [&>img]:h-auto! transition active:scale-95 ${
                isRight
                  ? "scale-105 border-[#388660] bg-[#EBF7F0] ring-4 ring-[#388660]/25"
                  : isMissed
                    ? "border-[#D6C9B5] bg-[#FAF6EE] opacity-45"
                    : "border-[#2B241E] bg-[#FFFDF8] hover:-translate-y-1 hover:bg-[#FFF9EB]"
              }`}
            >
              <TokenIllustration iconKey={card.icon_key} size={96} tintHex={card.color_hex} />
              {(solved || isMissed) && (
                <div>
                  <div className="text-base font-extrabold text-[#2B241E]">{card.word}</div>
                  <div className="text-[11px] font-semibold text-[#68594B]">
                    {card.phonics_sound}
                  </div>
                </div>
              )}
            </button>
          );
        })}
      </div>

      {solved && (
        <button
          type="button"
          onClick={pool.length < 2 ? onResetFilters : handleNextRound}
          className="animate-pop inline-flex items-center gap-2 rounded-full border-2 border-[#2B241E] bg-[#388660] px-8 py-3.5 text-base font-extrabold text-white shadow-sm"
        >
          <Sparkles className="h-5 w-5" /> {pool.length < 2 ? "看看其他图卡" : "下一张听音卡 →"}
        </button>
      )}
    </section>
  );
}
