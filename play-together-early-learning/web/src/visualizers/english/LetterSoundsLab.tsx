import { BookOpen, Sparkles, Target, Volume2 } from "lucide-react";
import { type ReactElement, useCallback, useEffect, useRef, useState } from "react";
import { LETTER_PHONICS_26, type LetterPhonicsItem } from "../../data/phonicsCatalog";
import { apiClient } from "../../services/apiClient";
import { speakText, stopSpeaking } from "../../speech/speechBridge";
import {
  playGentleNudge,
  playMarimbaStep,
  playSuccessChime,
  playTapPop,
} from "../../speech/soundEffects";
import { TokenIllustration } from "../SvgIcons";

interface Props {
  childId: string;
  onStarEarned: () => void;
}

interface QuizRound {
  target: LetterPhonicsItem;
  choices: LetterPhonicsItem[];
}

function buildQuizRound(excludeLetter?: string): QuizRound {
  const candidates = LETTER_PHONICS_26.filter((item) => item.letter !== excludeLetter);
  const shuffled = [...candidates].sort(() => Math.random() - 0.5);
  const target = shuffled[0] ?? LETTER_PHONICS_26[0];
  // Exclude homophones (c/k both /k/) and avoid f-vs-x confusion on anchor "fox"
  const distractors = LETTER_PHONICS_26.filter(
    (item) =>
      item.letter !== target.letter &&
      item.ipa !== target.ipa &&
      !(target.letter === "x" && item.letter === "f"),
  )
    .sort(() => Math.random() - 0.5)
    .slice(0, 3);
  const choices = [target, ...distractors].sort(() => Math.random() - 0.5);
  return { target, choices };
}

export function LetterSoundsLab({ childId, onStarEarned }: Props): ReactElement {
  const [subMode, setSubMode] = useState<"wall" | "quiz">("wall");
  const [activeLetter, setActiveLetter] = useState<string | null>(null);
  const listenRun = useRef(0);
  const [explored, setExplored] = useState<string[]>([]);
  const [quiz, setQuiz] = useState<QuizRound>(() => buildQuizRound());
  const [solved, setSolved] = useState(false);
  const [attempts, setAttempts] = useState(0);
  const [wrongLetter, setWrongLetter] = useState<string | null>(null);
  const [shakeSeq, setShakeSeq] = useState(0);
  const [feedback, setFeedback] = useState("");

  const startQuiz = useCallback((prevLetter?: string) => {
    const next = buildQuizRound(prevLetter);
    setQuiz(next);
    setSolved(false);
    setAttempts(0);
    setWrongLetter(null);
    setFeedback("");
    void speakText(
      `Listen! ${next.target.chantTts} Which letter says ${next.target.soundCueTts}?`,
      "en-US",
      { style: "phonics_clear" },
    );
  }, []);

  useEffect(() => {
    stopSpeaking();
    if (subMode === "quiz") {
      startQuiz();
    } else {
      setFeedback("");
      setWrongLetter(null);
    }
    return () => { listenRun.current += 1; stopSpeaking(); };
  }, [subMode, startQuiz]);

  const handleTapLetterCard = async (item: LetterPhonicsItem, idx: number) => {
    playMarimbaStep(idx % 8);
    setActiveLetter(item.letter);
    const token = ++listenRun.current;
    const finished = await speakText(item.chantTts, "en-US", { style: "phonics_clear" });
    if (token !== listenRun.current) return;
    setFeedback(finished ? "" : "声音没播完，再点一下字母听听吧。");
    if (!finished || explored.includes(item.letter)) return;
    const nextList = [...explored, item.letter];
    setExplored(nextList);
    if (nextList.length % 5 === 0 || nextList.length === LETTER_PHONICS_26.length) {
      onStarEarned();
    }
  };

  const handleQuizPick = (picked: LetterPhonicsItem) => {
    if (solved) return;
    const nextAttempt = attempts + 1;
    setAttempts(nextAttempt);
    if (picked.letter === quiz.target.letter) {
      playSuccessChime();
      setSolved(true);
      setWrongLetter(null);
      const msg = `太准啦！字母 ${picked.letter.toUpperCase()} ${picked.letter} 在单词里发 ${picked.ipa}，就像 ${picked.anchorWord}！`;
      setFeedback(msg);
      onStarEarned();
      void speakText(`Yes! ${picked.chantTts}`, "en-US", { style: "phonics_clear" });
      apiClient.recordEnglishLabPracticeSafe(childId, {
        skillId: "phonics_letters",
        correct: true,
        attemptNumber: nextAttempt,
        detailNote: `quiz_${picked.letter}`,
      });
    } else {
      playGentleNudge();
      setWrongLetter(picked.letter);
      setShakeSeq((n) => n + 1);
      setFeedback(`那是 ${picked.letter.toUpperCase()}（${picked.anchorWord}），再点喇叭听听要找的自然音哦！`);
      void speakText(`${picked.chantTts} Try again! ${quiz.target.chantTts}`, "en-US", {
        style: "phonics_clear",
      });
      apiClient.recordEnglishLabPracticeSafe(childId, {
        skillId: "phonics_letters",
        correct: false,
        attemptNumber: nextAttempt,
        detailNote: `miss_${quiz.target.letter}_picked_${picked.letter}`,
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
            setSubMode("wall");
          }}
          className={`tactile-btn inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-extrabold sm:text-sm ${
            subMode === "wall"
              ? "border-[#2B241E] bg-[#F6D58E] text-[#2B241E]"
              : "border-[#2B241E]/22 bg-[#FFFDF8] text-[#68594B]"
          }`}
        >
          <BookOpen className="h-4 w-4 text-[#2F72B0]" /> 26 字母自然发音墙（已听完 {explored.length}/26）
        </button>
        <button
          type="button"
          onClick={() => {
            playTapPop();
            setSubMode("quiz");
          }}
          className={`tactile-btn inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-extrabold sm:text-sm ${
            subMode === "quiz"
              ? "border-[#2B241E] bg-[#F6D58E] text-[#2B241E]"
              : "border-[#2B241E]/22 bg-[#FFFDF8] text-[#68594B]"
          }`}
        >
          <Target className="h-4 w-4 text-[#D96B43]" /> 听自然音找字母
        </button>
      </div>

      {subMode === "wall" ? (
        <div className="w-full space-y-3">
          <p className="rounded-2xl bg-[#FEF6E0] px-4 py-2.5 text-center text-xs font-extrabold text-[#7D520A] sm:text-sm">
            点任意字母听它在单词里的「自然发音」（比如 sss-sun、ah-apple），不是背字母歌里的字母名哦！
          </p>
          <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 md:grid-cols-6">
            {LETTER_PHONICS_26.map((item, idx) => {
              const isActive = activeLetter === item.letter;
              const isSeen = explored.includes(item.letter);
              return (
                <button
                  key={item.letter}
                  type="button"
                  onClick={() => void handleTapLetterCard(item, idx)}
                  style={{ backgroundColor: isActive ? "#EBF7F0" : item.accentBg }}
                  className={`flex flex-col items-center gap-1 rounded-2xl border-2 p-2.5 text-center transition active:scale-95 ${
                    isActive
                      ? "scale-105 border-[#388660] ring-2 ring-[#388660]/30"
                      : isSeen
                        ? "border-[#2B241E]"
                        : "border-[#2B241E]/30 hover:border-[#2B241E]"
                  }`}
                >
                  <div className="flex w-full items-center justify-between text-xs font-extrabold">
                    <span className="text-base text-[#2B241E]">
                      {item.letter.toUpperCase()}
                      {item.letter}
                    </span>
                    <span className="rounded bg-white/85 px-1.5 text-[10px] text-[#68594B]">
                      {item.ipa}
                    </span>
                  </div>
                  <TokenIllustration iconKey={item.iconKey} size={52} />
                  <span className="text-xs font-extrabold text-[#2B241E]">{item.anchorWord}</span>
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="flex w-full max-w-xl flex-col items-center gap-5 rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] p-6">
          <button
            type="button"
            onClick={() => void speakText(quiz.target.chantTts, "en-US", { style: "phonics_clear" })}
            className="inline-flex items-center gap-3 rounded-full border-2 border-[#2B241E] bg-[#F6D58E] px-6 py-3 text-base font-extrabold text-[#2B241E] shadow-sm transition hover:scale-105"
          >
            <Volume2 className="h-6 w-6" /> 再听一遍自然音
          </button>

          <TokenIllustration iconKey={quiz.target.iconKey} size={96} />

          <div className="grid w-full grid-cols-2 gap-3.5 sm:grid-cols-4">
            {quiz.choices.map((ch) => {
              const isRight = solved && ch.letter === quiz.target.letter;
              const isWrong = wrongLetter === ch.letter;
              return (
                <button
                  key={isWrong ? `${ch.letter}-err-${shakeSeq}` : ch.letter}
                  type="button"
                  disabled={solved}
                  onClick={() => handleQuizPick(ch)}
                  className={`flex h-22 flex-col items-center justify-center rounded-3xl border-2 text-3xl font-extrabold transition active:scale-95 ${
                    isRight
                      ? "scale-105 border-[#388660] bg-[#388660] text-white"
                      : isWrong
                        ? "animate-shake border-[#D96B43] bg-[#FFF5EE] text-[#D96B43]"
                        : "border-[#2B241E] bg-[#FAF6EE] text-[#2B241E] hover:bg-[#F6D58E]"
                  }`}
                >
                  <span>
                    {ch.letter.toUpperCase()} {ch.letter}
                  </span>
                </button>
              );
            })}
          </div>

          {solved && (
            <button
              type="button"
              onClick={() => {
                playTapPop();
                startQuiz(quiz.target.letter);
              }}
              className="animate-pop rounded-full border-2 border-[#2B241E] bg-[#D96B43] px-7 py-3 text-base font-extrabold text-white"
            >
              听下一个字母音 →
            </button>
          )}
        </div>
      )}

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
