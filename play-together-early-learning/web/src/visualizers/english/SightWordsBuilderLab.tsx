import { CheckCircle2, Puzzle, RotateCcw, Sparkles, Volume2 } from "lucide-react";
import { type ReactElement, useEffect, useRef, useState } from "react";
import {
  SIGHT_SENTENCE_MISSIONS,
  SIGHT_WORD_TILES,
  type SightWordTile,
} from "../../data/wordFamiliesAndSight";
import { apiClient } from "../../services/apiClient";
import { speakText, stopSpeaking } from "../../speech/speechBridge";
import {
  playFanfare,
  playGentleNudge,
  playMarimbaStep,
  playTapPop,
} from "../../speech/soundEffects";
import { TokenIllustration } from "../SvgIcons";

interface Props {
  childId: string;
  onStarEarned: () => void;
}

const GROUP_STYLE: Record<SightWordTile["group"], string> = {
  starter: "bg-[#FEF6E0] border-[#D89216]",
  verb: "bg-[#EBF7F0] border-[#388660]",
  describe: "bg-[#EBF3FA] border-[#2F72B0]",
  friend: "bg-[#FFF5EE] border-[#D96B43]",
};

export function SightWordsBuilderLab({ childId, onStarEarned }: Props): ReactElement {
  const [mode, setMode] = useState<"mission" | "free">("mission");
  const [missionIdx, setMissionIdx] = useState(0);
  const [tray, setTray] = useState<string[]>([]);
  const [solved, setSolved] = useState(false);
  const [attempts, setAttempts] = useState(0);
  const [feedback, setFeedback] = useState("");
  const scoredFreeRef = useRef<Set<string>>(new Set());

  const mission = SIGHT_SENTENCE_MISSIONS[missionIdx % SIGHT_SENTENCE_MISSIONS.length] ?? SIGHT_SENTENCE_MISSIONS[0];
  const targetSentence = mission.targetWords.join(" ");

  useEffect(() => {
    stopSpeaking();
    setTray([]);
    setSolved(false);
    setAttempts(0);
    setFeedback("");
    if (mode === "mission") {
      void speakText(targetSentence, "en-US");
    }
    return () => stopSpeaking();
  }, [mode, missionIdx, targetSentence]);

  const handleAddTile = (word: string) => {
    if (mode === "mission" && solved) return;
    if (tray.length >= 10) return;
    playMarimbaStep(tray.length % 7);
    setFeedback("");
    setTray((prev) => [...prev, word]);
    void speakText(word, "en-US");
  };

  const handleRemoveIndex = (idx: number) => {
    if (mode === "mission" && solved) return;
    playTapPop();
    stopSpeaking();
    setFeedback("");
    setTray((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSpeakTray = async () => {
    const sentence = tray.join(" ");
    if (!sentence.trim()) return;
    playTapPop();
    const completed = await speakText(sentence, "en-US");
    if (!completed || mode !== "free") return;
    const normalized = sentence.toLowerCase();
    setFeedback(`你拼出了：“${sentence}”。换一张词卡，听听有什么不同。`);
    // Free play rewards participation. Only the guided task has a verifiable answer.
    if (tray.length < 3 || scoredFreeRef.current.has(normalized)) return;
    scoredFreeRef.current.add(normalized);
    onStarEarned();
  };

  const handleCheckMission = () => {
    if (solved) return;
    const nextAttempt = attempts + 1;
    setAttempts(nextAttempt);
    const normTray = tray.map((w) => w.toLowerCase());
    const normTarget = mission.targetWords.map((w) => w.toLowerCase());
    const exact =
      normTray.length === normTarget.length && normTarget.every((w, i) => normTray[i] === w);

    if (exact) {
      playFanfare();
      setSolved(true);
      setFeedback(`太厉害啦！你用高频词自己拼出了完整英文句子：“${targetSentence}”！`);
      onStarEarned();
      void speakText(`Bravo! ${targetSentence}!`, "en-US");
      apiClient.recordEnglishLabPracticeSafe(childId, {
        skillId: "sight_words_build",
        correct: true,
        attemptNumber: nextAttempt,
        detailNote: mission.id,
      });
    } else {
      playGentleNudge();
      setFeedback("再点上面的小喇叭听一遍句子顺序，轻轻点已放的词卡可以撤回调整哦！");
      void speakText(targetSentence, "en-US");
      apiClient.recordEnglishLabPracticeSafe(childId, {
        skillId: "sight_words_build",
        correct: false,
        attemptNumber: nextAttempt,
        detailNote: `miss:${mission.id}`,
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
            setMode("mission");
          }}
          className={`tactile-btn inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-extrabold sm:text-sm ${
            mode === "mission"
              ? "border-[#2B241E] bg-[#F6D58E] text-[#2B241E]"
              : "border-[#2B241E]/22 bg-[#FFFDF8] text-[#68594B]"
          }`}
        >
          <Puzzle className="h-4 w-4 text-[#388660]" /> 听音拼句小挑战
        </button>
        <button
          type="button"
          onClick={() => {
            playTapPop();
            setMode("free");
          }}
          className={`tactile-btn inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-extrabold sm:text-sm ${
            mode === "free"
              ? "border-[#2B241E] bg-[#F6D58E] text-[#2B241E]"
              : "border-[#2B241E]/22 bg-[#FFFDF8] text-[#68594B]"
          }`}
        >
          <Sparkles className="h-4 w-4 text-[#D89216]" /> 自由高频词造句机
        </button>
      </div>

      {/* Prompt + sentence tray */}
      <div className="flex w-full flex-col items-center gap-4 rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] p-5 sm:p-6">
        {mode === "mission" ? (
          <div className="flex flex-wrap items-center justify-center gap-4">
            <TokenIllustration iconKey={mission.iconKey} size={74} />
            <div className="flex flex-col items-start gap-1.5">
              <button
                type="button"
                onClick={() => void speakText(targetSentence, "en-US")}
                className="inline-flex items-center gap-2 rounded-full border-2 border-[#2B241E] bg-[#F6D58E] px-5 py-2 text-sm font-extrabold text-[#2B241E] active:scale-95"
              >
                <Volume2 className="h-5 w-5" /> 听目标英文句（共 {mission.targetWords.length} 词）
              </button>
              <span className="text-xs font-bold text-[#68594B]">
                {solved ? targetSentence : mission.hintZh}
              </span>
            </div>
          </div>
        ) : (
          <p className="text-sm font-extrabold text-[#68594B]">
            点下面任意彩色词卡拼出你自己的英文句子，然后点「朗读整句」听听吧！
          </p>
        )}

        {/* Active sentence magnetic strip */}
        <div className="flex min-h-[76px] w-full flex-wrap items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[#2B241E]/30 bg-[#FAF6EE] p-3.5">
          {tray.length === 0 ? (
            <span className="text-sm font-bold text-[#68594B]/65">
              点下方高频词磁贴放进来组成句子（点已放磁贴可撤回）
            </span>
          ) : (
            tray.map((word, idx) => (
              <button
                key={`${word}-${idx}`}
                type="button"
                onClick={() => handleRemoveIndex(idx)}
                className="animate-pop rounded-xl border-2 border-[#2B241E] bg-white px-3.5 py-1.5 text-lg font-extrabold text-[#2B241E] shadow-2xs active:scale-90"
              >
                {word}
              </button>
            ))
          )}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            disabled={tray.length === 0}
            onClick={() => void handleSpeakTray()}
            className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#2B241E] bg-[#F6D58E] px-5 py-2 text-sm font-extrabold text-[#2B241E] disabled:opacity-40"
          >
            <Volume2 className="h-4 w-4" /> 朗读整句
          </button>

          {mode === "mission" && !solved && (
            <button
              type="button"
              disabled={tray.length === 0}
              onClick={handleCheckMission}
              className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#2B241E] bg-[#388660] px-6 py-2 text-sm font-extrabold text-white disabled:opacity-40"
            >
              <CheckCircle2 className="h-4 w-4" /> 拼好啦，检查！
            </button>
          )}

          {mode === "mission" && solved && (
            <button
              type="button"
              onClick={() => {
                playTapPop();
                setMissionIdx((n) => n + 1);
              }}
              className="animate-pop rounded-full border-2 border-[#2B241E] bg-[#D96B43] px-6 py-2 text-sm font-extrabold text-white"
            >
              拼下一句挑战 →
            </button>
          )}

          <button
            type="button"
            disabled={tray.length === 0 || (mode === "mission" && solved)}
            onClick={() => {
              playTapPop();
              stopSpeaking();
              setFeedback("");
              setTray([]);
            }}
            className="inline-flex items-center gap-1 rounded-full border border-[#2B241E]/30 bg-[#FAF6EE] px-3.5 py-2 text-xs font-bold disabled:opacity-35"
          >
            <RotateCcw className="h-3.5 w-3.5" /> 清空
          </button>
        </div>
      </div>

      {/* 24 Sight Word magnet bank */}
      <div className="w-full rounded-3xl border-2 border-[#2B241E]/20 bg-[#FFFDF8] p-4">
        <p className="mb-2.5 text-xs font-extrabold text-[#68594B]">
          24 个绘本高频核心词磁贴（点词即读、并加入句子）：
        </p>
        <div className="flex flex-wrap gap-2">
          {SIGHT_WORD_TILES.map((tile) => (
            <button
              key={tile.word}
              type="button"
              disabled={mode === "mission" && solved}
              onClick={() => handleAddTile(tile.word)}
              className={`inline-flex items-center gap-1.5 rounded-2xl border-2 px-3.5 py-2 text-base font-extrabold text-[#2B241E] shadow-2xs transition hover:scale-105 active:scale-95 disabled:opacity-45 ${GROUP_STYLE[tile.group]}`}
            >
              {tile.iconKey && <TokenIllustration iconKey={tile.iconKey} size={24} />}
              <span>{tile.word}</span>
            </button>
          ))}
        </div>
      </div>

      {feedback && (
        <div
          className={`animate-pop flex items-center gap-2 rounded-2xl px-5 py-3 text-center text-sm font-extrabold ${
            solved || mode === "free"
              ? "bg-[#EBF7F0] text-[#388660]"
              : "bg-[#FFF5EE] text-[#D96B43]"
          }`}
        >
          <Sparkles className="h-4 w-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}
    </div>
  );
}
