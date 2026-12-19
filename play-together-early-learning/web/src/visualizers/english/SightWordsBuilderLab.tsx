import { CheckCircle2, Download, Mic, Puzzle, RotateCcw, Sparkles, Volume2 } from "lucide-react";
import { type ReactElement, useEffect, useRef, useState } from "react";
import {
  SIGHT_SENTENCE_MISSIONS,
  SIGHT_WORD_TILES,
  type SightWordTile,
} from "../../data/wordFamiliesAndSight";
import { apiClient } from "../../services/apiClient";
import { downloadSentencePostcard } from "../../services/sentencePostcard";
import { canUseMicrophone, recordAndTranscribe, speakText, stopSpeaking } from "../../speech/speechBridge";
import { playFanfare, playGentleNudge, playMarimbaStep, playTapPop } from "../../speech/soundEffects";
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
  const [tierFilter, setTierFilter] = useState<0 | 1 | 2 | 3>(0);
  const [missionIdx, setMissionIdx] = useState(0);
  const [tray, setTray] = useState<string[]>([]);
  const [solved, setSolved] = useState(false);
  const [attempts, setAttempts] = useState(0);
  const [recording, setRecording] = useState(false);
  const [feedback, setFeedback] = useState("");
  const scoredFreeRef = useRef<Set<string>>(new Set());
  const abortRef = useRef<AbortController | null>(null);

  const visibleMissions =
    tierFilter === 0
      ? SIGHT_SENTENCE_MISSIONS
      : SIGHT_SENTENCE_MISSIONS.filter((m) => m.tier === tierFilter);
  const mission = visibleMissions[missionIdx % Math.max(1, visibleMissions.length)] ?? SIGHT_SENTENCE_MISSIONS[0];
  const targetSentence = mission.targetWords.join(" ");

  useEffect(() => {
    stopSpeaking();
    setTray([]);
    setSolved(false);
    setAttempts(0);
    setFeedback("");
    if (mode === "mission") void speakText(targetSentence, "en-US");
    return () => {
      abortRef.current?.abort();
      stopSpeaking();
    };
  }, [mode, missionIdx, targetSentence]);

  const handleReadAloud = async () => {
    const expected = (mode === "mission" ? targetSentence : tray.join(" ")).trim();
    if (!expected || recording) return;
    const controller = new AbortController();
    abortRef.current = controller;
    setRecording(true);
    setFeedback("正在听你大声朗读整句…");
    try {
      const heard = await recordAndTranscribe(4000, { language: "en", signal: controller.signal });
      if (controller.signal.aborted) return;
      const expectedTokens = expected.toLowerCase().match(/[a-z]+/g) ?? [];
      const heardSet = new Set(heard?.toLowerCase().match(/[a-z]+/g) ?? []);
      const hitCount = expectedTokens.filter((tok) => heardSet.has(tok)).length;
      const ratio = expectedTokens.length > 0 ? hitCount / expectedTokens.length : 0;
      if (ratio >= 0.5) {
        playFanfare();
        setFeedback(`朗读超级棒！听清了 ${hitCount}/${expectedTokens.length} 个词！`);
        onStarEarned();
      } else {
        playGentleNudge();
        setFeedback(
          heard ? `听到 “${heard}”，再点喇叭跟读一遍整句吧！` : "声音有点轻，靠得近一点再读一次哦！",
        );
      }
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setRecording(false);
    }
  };

  const handleCheckMission = () => {
    if (solved) return;
    const nextAttempt = attempts + 1;
    setAttempts(nextAttempt);
    const exact =
      tray.length === mission.targetWords.length &&
      mission.targetWords.every((w, i) => tray[i].toLowerCase() === w.toLowerCase());
    if (exact) {
      playFanfare();
      setSolved(true);
      setFeedback(`太厉害啦！完整拼出：“${targetSentence}”！`);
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
      setFeedback("再点喇叭听一遍顺序，点已放词卡可以撤回哦！");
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
    <div className="flex flex-col items-center gap-4">
      <div className="flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          onClick={() => {
            playTapPop();
            setMode("mission");
          }}
          className={`tactile-btn inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-extrabold sm:text-sm ${
            mode === "mission" ? "border-[#2B241E] bg-[#F6D58E]" : "border-[#2B241E]/22 bg-[#FFFDF8]"
          }`}
        >
          <Puzzle className="h-4 w-4 text-[#388660]" /> 20 关分级听音拼句
        </button>
        <button
          type="button"
          onClick={() => {
            playTapPop();
            setMode("free");
          }}
          className={`tactile-btn inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-extrabold sm:text-sm ${
            mode === "free" ? "border-[#2B241E] bg-[#F6D58E]" : "border-[#2B241E]/22 bg-[#FFFDF8]"
          }`}
        >
          <Sparkles className="h-4 w-4 text-[#D89216]" /> 自由造句&存明信片
        </button>
      </div>

      {mode === "mission" && (
        <div className="flex flex-wrap justify-center gap-1.5">
          {([0, 1, 2, 3] as const).map((tier) => (
            <button
              key={tier}
              type="button"
              onClick={() => {
                playTapPop();
                setTierFilter(tier);
                setMissionIdx(0);
              }}
              className={`rounded-full border px-3 py-0.5 text-xs font-extrabold ${
                tierFilter === tier ? "border-[#2B241E] bg-[#388660] text-white" : "border-[#2B241E]/25 bg-white text-[#68594B]"
              }`}
            >
              {tier === 0 ? "全部难度" : `L${tier} ${tier === 1 ? "入门" : tier === 2 ? "进阶" : "挑战"}`}
            </button>
          ))}
        </div>
      )}

      <div className="flex w-full flex-col items-center gap-4 rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] p-5">
        {mode === "mission" ? (
          <div className="flex flex-wrap items-center justify-center gap-3">
            <TokenIllustration iconKey={mission.iconKey} size={68} />
            <div className="flex flex-col items-start gap-1">
              <button
                type="button"
                onClick={() => void speakText(targetSentence, "en-US")}
                className="inline-flex items-center gap-2 rounded-full border-2 border-[#2B241E] bg-[#F6D58E] px-4 py-1.5 text-sm font-extrabold"
              >
                <Volume2 className="h-4 w-4" /> 听目标句（{mission.targetWords.length} 词）
              </button>
              <span className="text-xs font-bold text-[#68594B]">
                {solved ? targetSentence : mission.hintZh}
              </span>
            </div>
          </div>
        ) : (
          <p className="text-sm font-extrabold text-[#68594B]">
            自由拼出你的英文句子，朗读后还能一键存成明信片留念！
          </p>
        )}

        <div className="flex min-h-[72px] w-full flex-wrap items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[#2B241E]/30 bg-[#FAF6EE] p-3">
          {tray.length === 0 ? (
            <span className="text-sm font-bold text-[#68594B]/65">点下方词卡放进来（点已放可撤回）</span>
          ) : (
            tray.map((word, idx) => (
              <button
                key={`${word}-${idx}`}
                type="button"
                onClick={() => {
                  if (mode === "mission" && solved) return;
                  playTapPop();
                  setTray((prev) => prev.filter((_, i) => i !== idx));
                }}
                className="animate-pop rounded-xl border-2 border-[#2B241E] bg-white px-3 py-1 text-base font-extrabold"
              >
                {word}
              </button>
            ))
          )}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            disabled={tray.length === 0}
            onClick={() => {
              const sentence = tray.join(" ");
              if (!sentence) return;
              void speakText(sentence, "en-US").then((ok) => {
                if (ok && mode === "free" && tray.length >= 3 && !scoredFreeRef.current.has(sentence.toLowerCase())) {
                  scoredFreeRef.current.add(sentence.toLowerCase());
                  onStarEarned();
                }
              });
            }}
            className="inline-flex items-center gap-1 rounded-full border-2 border-[#2B241E] bg-[#F6D58E] px-4 py-2 text-xs font-extrabold disabled:opacity-40 sm:text-sm"
          >
            <Volume2 className="h-4 w-4" /> 朗读整句
          </button>

          {canUseMicrophone() && (mode === "free" ? tray.length > 0 : true) && (
            <button
              type="button"
              disabled={recording}
              onClick={() => void handleReadAloud()}
              className="inline-flex items-center gap-1 rounded-full border-2 border-[#2B241E] bg-[#2F72B0] px-4 py-2 text-xs font-extrabold text-white disabled:opacity-45 sm:text-sm"
            >
              <Mic className="h-4 w-4" /> {recording ? "正在听…" : "我来朗读整句"}
            </button>
          )}

          {mode === "free" && tray.length > 0 && (
            <button
              type="button"
              onClick={() => {
                playTapPop();
                downloadSentencePostcard(tray.join(" "));
                setFeedback("已保存英文句子明信片到下载目录啦！");
              }}
              className="inline-flex items-center gap-1 rounded-full border-2 border-[#2B241E] bg-[#FFF5EE] px-4 py-2 text-xs font-extrabold text-[#9C441F] sm:text-sm"
            >
              <Download className="h-4 w-4" /> 存成明信片
            </button>
          )}

          {mode === "mission" && !solved && (
            <button
              type="button"
              disabled={tray.length === 0}
              onClick={handleCheckMission}
              className="inline-flex items-center gap-1 rounded-full border-2 border-[#2B241E] bg-[#388660] px-5 py-2 text-xs font-extrabold text-white disabled:opacity-40 sm:text-sm"
            >
              <CheckCircle2 className="h-4 w-4" /> 检查！
            </button>
          )}

          {mode === "mission" && solved && (
            <button
              type="button"
              onClick={() => {
                playTapPop();
                setMissionIdx((n) => n + 1);
              }}
              className="animate-pop rounded-full border-2 border-[#2B241E] bg-[#D96B43] px-5 py-2 text-xs font-extrabold text-white sm:text-sm"
            >
              下一关 →
            </button>
          )}

          <button
            type="button"
            disabled={tray.length === 0 || (mode === "mission" && solved)}
            onClick={() => {
              playTapPop();
              setTray([]);
            }}
            className="inline-flex items-center gap-1 rounded-full border border-[#2B241E]/30 bg-[#FAF6EE] px-3 py-2 text-xs font-bold disabled:opacity-35"
          >
            <RotateCcw className="h-3.5 w-3.5" /> 清空
          </button>
        </div>
      </div>

      <div className="w-full rounded-3xl border-2 border-[#2B241E]/20 bg-[#FFFDF8] p-4">
        <p className="mb-2 text-xs font-extrabold text-[#68594B]">
          {SIGHT_WORD_TILES.length} 个 Dolch 高频核心词磁贴：
        </p>
        <div className="flex flex-wrap gap-2">
          {SIGHT_WORD_TILES.map((tile) => (
            <button
              key={tile.word}
              type="button"
              disabled={mode === "mission" && solved}
              onClick={() => {
                if (tray.length >= 10) return;
                playMarimbaStep(tray.length % 7);
                setTray((prev) => [...prev, tile.word]);
                void speakText(tile.word, "en-US");
              }}
              className={`inline-flex items-center gap-1 rounded-2xl border-2 px-3 py-1.5 text-sm font-extrabold transition active:scale-95 disabled:opacity-45 sm:text-base ${GROUP_STYLE[tile.group]}`}
            >
              {tile.iconKey && <TokenIllustration iconKey={tile.iconKey} size={22} />}
              <span>{tile.word}</span>
            </button>
          ))}
        </div>
      </div>

      {feedback && (
        <div
          className={`flex items-center gap-2 rounded-2xl px-4 py-2.5 text-center text-sm font-extrabold ${
            solved || mode === "free" ? "bg-[#EBF7F0] text-[#388660]" : "bg-[#FFF5EE] text-[#D96B43]"
          }`}
        >
          <Sparkles className="h-4 w-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}
    </div>
  );
}
