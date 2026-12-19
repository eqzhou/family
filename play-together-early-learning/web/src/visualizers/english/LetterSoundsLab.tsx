import { BookOpen, Pencil, Sparkles, Target, Volume2 } from "lucide-react";
import { type ReactElement, useCallback, useEffect, useRef, useState } from "react";
import { LETTER_PHONICS_26, type LetterPhonicsItem } from "../../data/phonicsCatalog";
import { apiClient } from "../../services/apiClient";
import { speakText, stopSpeaking } from "../../speech/speechBridge";
import { playGentleNudge, playMarimbaStep, playSuccessChime, playTapPop } from "../../speech/soundEffects";
import { TokenIllustration } from "../SvgIcons";
import { LetterMatchTracePanel } from "./LetterMatchTracePanel";

interface Props {
  childId: string;
  onStarEarned: () => void;
}

type LetterStats = Record<string, { ok: number; miss: number }>;

function readLetterStats(childId: string): LetterStats {
  try {
    const raw = window.localStorage.getItem(`phonics_letters_v1:${childId}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === "object" ? (parsed as LetterStats) : {};
  } catch {
    return {};
  }
}

function saveLetterStats(childId: string, stats: LetterStats): void {
  try {
    window.localStorage.setItem(`phonics_letters_v1:${childId}`, JSON.stringify(stats));
  } catch {
    // Ignore storage quota errors in restricted browsing modes.
  }
}

interface QuizRound {
  target: LetterPhonicsItem;
  choices: LetterPhonicsItem[];
}

function buildWeightedQuizRound(stats: LetterStats, excludeLetter?: string): QuizRound {
  const candidates = LETTER_PHONICS_26.filter((item) => item.letter !== excludeLetter);
  // Prioritize letters with higher miss-to-ok ratio so kids review weak sounds automatically!
  const weakPool = candidates.filter((item) => {
    const st = stats[item.letter];
    return st && st.miss > st.ok;
  });
  const pool = weakPool.length > 0 && Math.random() < 0.65 ? weakPool : candidates;
  const target = pool[Math.floor(Math.random() * pool.length)] ?? LETTER_PHONICS_26[0];
  const distractors = LETTER_PHONICS_26.filter(
    (item) =>
      item.letter !== target.letter &&
      item.ipa !== target.ipa &&
      !(target.letter === "x" && item.letter === "f"),
  )
    .sort(() => Math.random() - 0.5)
    .slice(0, 3);
  return { target, choices: [target, ...distractors].sort(() => Math.random() - 0.5) };
}

export function LetterSoundsLab({ childId, onStarEarned }: Props): ReactElement {
  const [subMode, setSubMode] = useState<"wall" | "quiz1" | "quiz2" | "trace">("wall");
  const [stats, setStats] = useState<LetterStats>(() => readLetterStats(childId));
  const [activeLetter, setActiveLetter] = useState<string | null>(null);
  const listenRun = useRef(0);
  const [explored, setExplored] = useState<string[]>([]);
  const [quiz, setQuiz] = useState<QuizRound>(() => buildWeightedQuizRound(readLetterStats(childId)));
  const [solved, setSolved] = useState(false);
  const [attempts, setAttempts] = useState(0);
  const [wrongLetter, setWrongLetter] = useState<string | null>(null);
  const [feedback, setFeedback] = useState("");

  useEffect(() => {
    setStats(readLetterStats(childId));
  }, [childId]);

  const startQuiz = useCallback(
    (mode: "quiz1" | "quiz2", prevLetter?: string) => {
      const next = buildWeightedQuizRound(stats, prevLetter);
      setQuiz(next);
      setSolved(false);
      setAttempts(0);
      setWrongLetter(null);
      setFeedback("");
      const spoken =
        mode === "quiz2"
          ? `${next.target.soundCueTts}... ${next.target.soundCueTts}!`
          : `Listen! ${next.target.chantTts} Which letter says ${next.target.soundCueTts}?`;
      void speakText(spoken, "en-US", { style: "phonics_clear" });
    },
    [stats],
  );

  useEffect(() => {
    stopSpeaking();
    if (subMode === "quiz1" || subMode === "quiz2") startQuiz(subMode);
    else {
      setFeedback("");
      setWrongLetter(null);
    }
    return () => {
      listenRun.current += 1;
      stopSpeaking();
    };
  }, [subMode, startQuiz]);

  const bumpStat = (letter: string, ok: boolean) => {
    setStats((prev) => {
      const cur = prev[letter] ?? { ok: 0, miss: 0 };
      const next = { ...prev, [letter]: { ok: cur.ok + (ok ? 1 : 0), miss: cur.miss + (ok ? 0 : 1) } };
      saveLetterStats(childId, next);
      return next;
    });
  };

  const handleTapLetterCard = async (item: LetterPhonicsItem, idx: number) => {
    playMarimbaStep(idx % 8);
    setActiveLetter(item.letter);
    const token = ++listenRun.current;
    const finished = await speakText(item.chantTts, "en-US", { style: "phonics_clear" });
    if (token !== listenRun.current) return;
    if (!finished || explored.includes(item.letter)) return;
    const nextList = [...explored, item.letter];
    setExplored(nextList);
    if (nextList.length % 5 === 0 || nextList.length === LETTER_PHONICS_26.length) onStarEarned();
  };

  const handleQuizPick = (picked: LetterPhonicsItem) => {
    if (solved) return;
    const nextAttempt = attempts + 1;
    setAttempts(nextAttempt);
    if (picked.letter === quiz.target.letter) {
      playSuccessChime();
      setSolved(true);
      setWrongLetter(null);
      bumpStat(picked.letter, true);
      setFeedback(`太准啦！${picked.letter.toUpperCase()} ${picked.letter} 发 ${picked.ipa}，就像 ${picked.anchorWord}！`);
      onStarEarned();
      void speakText(`Yes! ${picked.chantTts}`, "en-US", { style: "phonics_clear" });
      apiClient.recordEnglishLabPracticeSafe(childId, {
        skillId: "phonics_letters",
        correct: true,
        attemptNumber: nextAttempt,
        detailNote: `${subMode}_${picked.letter}`,
      });
    } else {
      playGentleNudge();
      setWrongLetter(picked.letter);
      bumpStat(quiz.target.letter, false);
      setFeedback(`那是 ${picked.letter.toUpperCase()}，再听一遍要找的纯音素吧！`);
      void speakText(
        subMode === "quiz2" ? `${quiz.target.soundCueTts}!` : `${picked.chantTts} Try again! ${quiz.target.soundCueTts}`,
        "en-US",
        { style: "phonics_clear" },
      );
      apiClient.recordEnglishLabPracticeSafe(childId, {
        skillId: "phonics_letters",
        correct: false,
        attemptNumber: nextAttempt,
        detailNote: `miss_${subMode}_${quiz.target.letter}`,
      });
    }
  };

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="flex flex-wrap items-center justify-center gap-2">
        {(
          [
            { id: "wall", label: `自然音墙 (${explored.length}/26)`, Icon: BookOpen },
            { id: "quiz1", label: "L1 看图听音", Icon: Target },
            { id: "quiz2", label: "L2 纯音无图挑战", Icon: Volume2 },
            { id: "trace", label: "大小写配对&描红", Icon: Pencil },
          ] as const
        ).map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => {
              playTapPop();
              setSubMode(id);
            }}
            className={`tactile-btn inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-extrabold sm:text-sm ${
              subMode === id
                ? "border-[#2B241E] bg-[#F6D58E] text-[#2B241E]"
                : "border-[#2B241E]/22 bg-[#FFFDF8] text-[#68594B]"
            }`}
          >
            <Icon className="h-3.5 w-3.5" /> {label}
          </button>
        ))}
      </div>

      {subMode === "wall" ? (
        <div className="grid w-full grid-cols-3 gap-2.5 sm:grid-cols-4 md:grid-cols-6">
          {LETTER_PHONICS_26.map((item, idx) => {
            const st = stats[item.letter];
            const isWeak = Boolean(st && st.miss > st.ok);
            return (
              <button
                key={item.letter}
                type="button"
                onClick={() => void handleTapLetterCard(item, idx)}
                style={{ backgroundColor: activeLetter === item.letter ? "#EBF7F0" : item.accentBg }}
                className={`flex flex-col items-center gap-1 rounded-2xl border-2 p-2.5 text-center transition active:scale-95 ${
                  activeLetter === item.letter
                    ? "scale-105 border-[#388660]"
                    : isWeak
                      ? "border-[#D96B43]"
                      : "border-[#2B241E]/30 hover:border-[#2B241E]"
                }`}
              >
                <div className="flex w-full items-center justify-between text-xs font-extrabold">
                  <span className="text-base">{item.letter.toUpperCase()}{item.letter}</span>
                  <span className="rounded bg-white/85 px-1 text-[10px] text-[#68594B]">
                    {isWeak ? "待巩固" : item.ipa}
                  </span>
                </div>
                <TokenIllustration iconKey={item.iconKey} size={48} />
                <span className="text-xs font-extrabold">{item.anchorWord}</span>
              </button>
            );
          })}
        </div>
      ) : subMode === "trace" ? (
        <LetterMatchTracePanel
          onMatchSolved={(letter) => {
            bumpStat(letter, true);
            onStarEarned();
          }}
        />
      ) : (
        <div className="flex w-full max-w-xl flex-col items-center gap-5 rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] p-6">
          <button
            type="button"
            onClick={() =>
              void speakText(
                subMode === "quiz2" ? `${quiz.target.soundCueTts}... ${quiz.target.soundCueTts}!` : quiz.target.chantTts,
                "en-US",
                { style: "phonics_clear" },
              )
            }
            className="inline-flex items-center gap-2.5 rounded-full border-2 border-[#2B241E] bg-[#F6D58E] px-6 py-3 text-base font-extrabold shadow-sm"
          >
            <Volume2 className="h-6 w-6" /> {subMode === "quiz2" ? "只听孤立音素（无图提示）" : "再听一遍自然音"}
          </button>

          {subMode === "quiz1" && <TokenIllustration iconKey={quiz.target.iconKey} size={96} />}

          <div className="grid w-full grid-cols-2 gap-3.5 sm:grid-cols-4">
            {quiz.choices.map((ch) => {
              const isRight = solved && ch.letter === quiz.target.letter;
              const isWrong = wrongLetter === ch.letter;
              return (
                <button
                  key={ch.letter}
                  type="button"
                  disabled={solved}
                  onClick={() => handleQuizPick(ch)}
                  className={`flex h-20 items-center justify-center rounded-3xl border-2 text-3xl font-extrabold transition ${
                    isRight
                      ? "border-[#388660] bg-[#388660] text-white"
                      : isWrong
                        ? "animate-shake border-[#D96B43] bg-[#FFF5EE] text-[#D96B43]"
                        : "border-[#2B241E] bg-[#FAF6EE] hover:bg-[#F6D58E]"
                  }`}
                >
                  {ch.letter.toUpperCase()} {ch.letter}
                </button>
              );
            })}
          </div>

          {solved && (
            <button
              type="button"
              onClick={() => {
                playTapPop();
                startQuiz(subMode, quiz.target.letter);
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
          className={`flex items-center gap-2 rounded-2xl px-5 py-3 text-center text-sm font-extrabold ${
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
