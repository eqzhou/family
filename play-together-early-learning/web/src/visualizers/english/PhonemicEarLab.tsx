import { Ear, Music, Sparkles, Volume2 } from "lucide-react";
import { type ReactElement, useEffect, useState } from "react";
import {
  BEGINNING_SOUND_ROUNDS,
  type BeginningSoundRound,
  type EarWordOption,
  RHYME_ROUNDS,
  type RhymeRound,
} from "../../data/phonicsCatalog";
import { apiClient } from "../../services/apiClient";
import { speakText, stopSpeaking } from "../../speech/speechBridge";
import { playGentleNudge, playSuccessChime, playTapPop } from "../../speech/soundEffects";
import { TokenIllustration } from "../SvgIcons";

interface Props {
  childId: string;
  onStarEarned: () => void;
}

type EarMode = "rhyme" | "beginning";

function shuffleOptions(match: EarWordOption, distractors: EarWordOption[]): EarWordOption[] {
  return [match, ...distractors].sort(() => Math.random() - 0.5);
}

function buildOptionsFor(mode: EarMode, idx: number): EarWordOption[] {
  if (mode === "rhyme") {
    const r = RHYME_ROUNDS[idx % RHYME_ROUNDS.length] ?? RHYME_ROUNDS[0];
    return shuffleOptions(r.match, r.distractors);
  }
  const b = BEGINNING_SOUND_ROUNDS[idx % BEGINNING_SOUND_ROUNDS.length] ?? BEGINNING_SOUND_ROUNDS[0];
  return shuffleOptions(b.match, b.distractors);
}

export function PhonemicEarLab({ childId, onStarEarned }: Props): ReactElement {
  const [mode, setMode] = useState<EarMode>("rhyme");
  const [roundIdx, setRoundIdx] = useState(0);
  const [options, setOptions] = useState<EarWordOption[]>(() => buildOptionsFor("rhyme", 0));
  const [solved, setSolved] = useState(false);
  const [attempts, setAttempts] = useState(0);
  const [wrongWord, setWrongWord] = useState<string | null>(null);
  const [shakeSeq, setShakeSeq] = useState(0);
  const [feedback, setFeedback] = useState("");

  const rhymeRound: RhymeRound = RHYME_ROUNDS[roundIdx % RHYME_ROUNDS.length] ?? RHYME_ROUNDS[0];
  const beginRound: BeginningSoundRound =
    BEGINNING_SOUND_ROUNDS[roundIdx % BEGINNING_SOUND_ROUNDS.length] ?? BEGINNING_SOUND_ROUNDS[0];

  const speakRoundPrompt = (targetMode: EarMode, idx: number) => {
    if (targetMode === "rhyme") {
      const r = RHYME_ROUNDS[idx % RHYME_ROUNDS.length] ?? RHYME_ROUNDS[0];
      void speakText(
        `Listen! ${r.anchor.word}... ${r.anchor.word}! Which picture rhymes with ${r.anchor.word}?`,
        "en-US",
        { style: "phonics_clear" },
      );
    } else {
      const b =
        BEGINNING_SOUND_ROUNDS[idx % BEGINNING_SOUND_ROUNDS.length] ?? BEGINNING_SOUND_ROUNDS[0];
      void speakText(
        `Listen! ${b.soundCueTts}, ${b.soundCueTts}, ${b.anchor.word}! Which one starts with ${b.soundCueTts}?`,
        "en-US",
        { style: "phonics_clear" },
      );
    }
  };

  useEffect(() => {
    speakRoundPrompt(mode, roundIdx);
    return () => stopSpeaking();
  }, [mode, roundIdx]);

  const switchRound = (nextMode: EarMode, nextIdx: number) => {
    stopSpeaking();
    setMode(nextMode);
    setRoundIdx(nextIdx);
    setOptions(buildOptionsFor(nextMode, nextIdx));
    setSolved(false);
    setAttempts(0);
    setWrongWord(null);
    setFeedback("");
  };

  const anchor = mode === "rhyme" ? rhymeRound.anchor : beginRound.anchor;
  const targetWord = mode === "rhyme" ? rhymeRound.match.word : beginRound.match.word;

  const handlePickOption = (opt: EarWordOption) => {
    if (solved) return;
    const nextAttempt = attempts + 1;
    setAttempts(nextAttempt);
    if (opt.word === targetWord) {
      playSuccessChime();
      setSolved(true);
      setWrongWord(null);
      const celebrateEn =
        mode === "rhyme"
          ? `Awesome! ${anchor.word} and ${opt.word} rhyme!`
          : `Yay! ${beginRound.soundCueTts}, ${anchor.word}! ${beginRound.soundCueTts}, ${opt.word}!`;
      const msgZh =
        mode === "rhyme"
          ? `小耳朵太灵啦！${anchor.word} 和 ${opt.word} 尾音都是 ${rhymeRound.rhymeFamilyLabel}，完美押韵！`
          : `听得太准啦！${anchor.word} 和 ${opt.word} 开头都发字母 ${beginRound.letter.toUpperCase()} 的自然音！`;
      setFeedback(msgZh);
      onStarEarned();
      void speakText(celebrateEn, "en-US", { style: "phonics_clear" });
      apiClient.recordEnglishLabPracticeSafe(childId, {
        skillId: "phonemic_rhyme",
        correct: true,
        attemptNumber: nextAttempt,
        detailNote: `${mode}:${anchor.word}-${opt.word}`,
      });
    } else {
      playGentleNudge();
      setWrongWord(opt.word);
      setShakeSeq((n) => n + 1);
      const retryCue =
        mode === "rhyme"
          ? `${opt.word}... listen again! ${anchor.word}!`
          : `${opt.word}... listen again! ${beginRound.soundCueTts}, ${anchor.word}!`;
      void speakText(retryCue, "en-US", { style: "phonics_clear" });
      setFeedback("再点图片右上角的小喇叭对比听一听，哪个声音最像好朋友？");
      apiClient.recordEnglishLabPracticeSafe(childId, {
        skillId: "phonemic_rhyme",
        correct: false,
        attemptNumber: nextAttempt,
        detailNote: `miss:${mode}:${opt.word}`,
      });
    }
  };

  return (
    <div className="flex flex-col items-center gap-5">
      <div className="flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          onClick={() => {
            playTapPop();
            if (mode !== "rhyme") switchRound("rhyme", roundIdx);
          }}
          className={`tactile-btn inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-extrabold sm:text-sm ${
            mode === "rhyme"
              ? "border-[#2B241E] bg-[#F6D58E] text-[#2B241E]"
              : "border-[#2B241E]/22 bg-[#FFFDF8] text-[#68594B]"
          }`}
        >
          <Music className="h-4 w-4 text-[#D96B43]" /> 找押韵好朋友（听尾音）
        </button>
        <button
          type="button"
          onClick={() => {
            playTapPop();
            if (mode !== "beginning") switchRound("beginning", roundIdx);
          }}
          className={`tactile-btn inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-extrabold sm:text-sm ${
            mode === "beginning"
              ? "border-[#2B241E] bg-[#F6D58E] text-[#2B241E]"
              : "border-[#2B241E]/22 bg-[#FFFDF8] text-[#68594B]"
          }`}
        >
          <Ear className="h-4 w-4 text-[#388660]" /> 找同首音伙伴（听开头）
        </button>
      </div>

      <div className="flex w-full flex-col items-center gap-5 rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-center gap-3 text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FEF6E0] px-4 py-1 text-xs font-extrabold text-[#7D520A] sm:text-sm">
            <Ear className="h-4 w-4 text-[#D96B43]" />
            {mode === "rhyme"
              ? "不看字母用耳朵听！哪张图的尾音和它押韵？"
              : "竖起小耳朵听开头第一个音！哪张图和它同一个首音？"}
          </span>
        </div>

        {/* Anchor picture button */}
        <button
          type="button"
          onClick={() => {
            playTapPop();
            if (mode === "rhyme") {
              void speakText(`${anchor.word}, ${anchor.word}!`, "en-US", { style: "phonics_clear" });
            } else {
              void speakText(`${beginRound.soundCueTts}, ${beginRound.soundCueTts}, ${anchor.word}!`, "en-US", {
                style: "phonics_clear",
              });
            }
          }}
          className="flex items-center gap-4 rounded-3xl border-2 border-[#2B241E] bg-[#FFF8EB] px-6 py-4 shadow-sm transition hover:scale-103 active:scale-95"
        >
          <TokenIllustration iconKey={anchor.iconKey} size={88} />
          <div className="flex flex-col items-start gap-1 text-left">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F6D58E] px-3 py-1 text-xs font-extrabold text-[#2B241E]">
              <Volume2 className="h-4 w-4" /> 点我反复听示范音
            </span>
            {solved && (
              <span className="animate-pop text-2xl font-extrabold text-[#2B241E]">
                {anchor.word}
              </span>
            )}
          </div>
        </button>

        {/* 3 picture choices — each has a tiny ear preview button so zero-base kids can listen before picking */}
        <div className="grid w-full max-w-xl grid-cols-1 gap-4 sm:grid-cols-3">
          {options.map((opt) => {
            const isCorrectCard = solved && opt.word === targetWord;
            const isWrong = wrongWord === opt.word;
            return (
              <div
                key={isWrong ? `${opt.word}-err-${shakeSeq}` : opt.word}
                className={`relative flex flex-col items-center rounded-3xl border-2 p-4 transition ${
                  isCorrectCard
                    ? "scale-105 border-[#388660] bg-[#EBF7F0] ring-4 ring-[#388660]/25"
                    : isWrong
                      ? "animate-shake border-[#D96B43] bg-[#FFF5EE]"
                      : "border-[#2B241E] bg-[#FAF6EE] hover:-translate-y-1 hover:bg-[#FFF9EB]"
                }`}
              >
                <button
                  type="button"
                  aria-label={`先听一听 ${opt.word}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    playTapPop();
                    void speakText(opt.word, "en-US");
                  }}
                  className="absolute right-2.5 top-2.5 flex h-9 w-9 items-center justify-center rounded-full border border-[#2B241E]/25 bg-white text-[#2B241E] hover:bg-[#F6D58E]"
                >
                  <Volume2 className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  disabled={solved}
                  onClick={() => handlePickOption(opt)}
                  className="flex w-full flex-col items-center gap-2 pt-3"
                >
                  <TokenIllustration iconKey={opt.iconKey} size={82} />
                  <span className="rounded-full bg-white px-3.5 py-1 text-sm font-extrabold text-[#2B241E]">
                    {solved ? opt.word : "点我选它"}
                  </span>
                </button>
              </div>
            );
          })}
        </div>

        {solved && (
          <button
            type="button"
            onClick={() => {
              playTapPop();
              switchRound(mode, roundIdx + 1);
            }}
            className="animate-pop rounded-full border-2 border-[#2B241E] bg-[#D96B43] px-7 py-3 text-base font-extrabold text-white active:scale-95"
          >
            再来一题磨耳朵 →
          </button>
        )}
      </div>

      {feedback && (
        <div
          className={`animate-pop flex items-center gap-2 rounded-2xl px-5 py-3 text-center text-sm font-extrabold ${
            solved ? "bg-[#EBF7F0] text-[#388660]" : "bg-[#FFF5EE] text-[#D96B43]"
          }`}
        >
          <Sparkles className="h-4 w-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}
    </div>
  );
}
