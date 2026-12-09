import { Sparkles, Volume2 } from "lucide-react";
import { type ReactElement, useCallback, useEffect, useState } from "react";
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

const SNACKS = [
  { key: "strawberry", name: "颗草莓" },
  { key: "apple", name: "个红苹果" },
  { key: "banana", name: "根香蕉" },
  { key: "egg", name: "个鸡蛋" },
] as const;

interface FeedRound {
  target: number; // 1..5
  snackKey: string;
  snackName: string;
}

function nextRound(): FeedRound {
  const snack = SNACKS[Math.floor(Math.random() * SNACKS.length)] ?? SNACKS[0];
  const target = Math.floor(Math.random() * 5) + 1;
  return { target, snackKey: snack.key, snackName: snack.name };
}

export function ToddlerFeedDinoLab({ childId, onStarEarned }: Props): ReactElement {
  const [round, setRound] = useState<FeedRound>(() => nextRound());
  const [plateCount, setPlateCount] = useState(0);
  const [dinoHopKey, setDinoHopKey] = useState(0);
  const [solved, setSolved] = useState(false);
  const [feedback, setFeedback] = useState("");

  const startNew = useCallback(() => {
    const r = nextRound();
    setRound(r);
    setPlateCount(0);
    setSolved(false);
    setFeedback("");
    void speakText(`小恐龙肚子饿啦！请喂它正好 ${r.target} ${r.snackName}！`, "zh-CN");
  }, []);

  useEffect(() => {
    void speakText(`小恐龙肚子饿啦！请喂它正好 ${round.target} ${round.snackName}！`, "zh-CN");
    return () => stopSpeaking();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleFeedOne = () => {
    if (solved || plateCount >= 6) return;
    const next = plateCount + 1;
    setPlateCount(next);
    setDinoHopKey((k) => k + 1);
    playMarimbaStep(next - 1);
    void speakText(String(next), "zh-CN");
  };

  const handleTakeBackOne = () => {
    if (solved || plateCount <= 0) return;
    playTapPop();
    setPlateCount((c) => Math.max(0, c - 1));
  };

  const handleEatNow = () => {
    if (solved) return;
    if (plateCount === round.target) {
      playFanfare();
      setSolved(true);
      setDinoHopKey((k) => k + 1);
      const msg = `啊呜啊呜！小恐龙正好吃了 ${round.target} ${round.snackName}，吃得饱饱的，真棒！`;
      setFeedback(msg);
      onStarEarned();
      void speakText(msg, "zh-CN");
      apiClient.recordMathLabPracticeSafe(childId, {
        skillId: "toddler_feed",
        correct: true,
        detailNote: `fed_${round.target}_${round.snackKey}`,
      });
    } else if (plateCount < round.target) {
      playGentleNudge();
      const msg = `现在盘子里只有 ${plateCount} 个，小恐龙还没吃饱，再喂它几个吧！`;
      setFeedback(msg);
      void speakText(msg, "zh-CN");
    } else {
      playGentleNudge();
      const msg = `哎呀多放啦！现在有 ${plateCount} 个，点一下盘子里的果子拿回几个哦！`;
      setFeedback(msg);
      void speakText(msg, "zh-CN");
    }
  };

  return (
    <div className="flex flex-col items-center gap-5">
      <div className="flex flex-wrap items-center justify-center gap-4 rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] p-5 sm:p-6">
        <div key={`dino-${dinoHopKey}`} className="animate-pop flex flex-col items-center">
          <TokenIllustration iconKey="dino" size={116} />
        </div>

        <div className="flex flex-col items-center gap-2 rounded-2xl bg-[#FEF6E0] px-5 py-3 text-center">
          <div className="flex items-center gap-2">
            <span className="text-xl font-extrabold text-[#2B241E] sm:text-2xl">
              我想吃 <span className="text-3xl text-[#D96B43]">{round.target}</span>{" "}
              {round.snackName}！
            </span>
            <button
              type="button"
              aria-label="再听一遍"
              onClick={() =>
                void speakText(
                  `小恐龙想吃正好 ${round.target} ${round.snackName}！`,
                  "zh-CN",
                )
              }
              className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-[#2B241E] bg-[#F6D58E]"
            >
              <Volume2 className="h-5 w-5" />
            </button>
          </div>
          {/* Visual dot preview for 3.5yo who doesn't read digits yet */}
          <div className="flex items-center gap-1.5">
            {Array.from({ length: round.target }, (_, i) => (
              <span
                key={i}
                className={`h-4 w-4 rounded-full border-2 border-[#2B241E] transition ${
                  i < plateCount
                    ? plateCount > round.target
                      ? "bg-[#D96B43]"
                      : "bg-[#388660]"
                    : "bg-white"
                }`}
              />
            ))}
            {plateCount > round.target && (
              <span className="ml-1 rounded-full bg-[#FFF5EE] px-2 py-0.5 text-[11px] font-extrabold text-[#D96B43]">
                多放了 {plateCount - round.target} 个
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Dino's snack plate */}
      <div className="flex min-h-[126px] w-full max-w-lg flex-col items-center justify-between gap-2 rounded-3xl border-2 border-dashed border-[#388660]/60 bg-[#F2FBF6] p-4">
        <div className="flex w-full items-center justify-between text-xs font-extrabold text-[#225C3E]">
          <span>小恐龙的餐盘（点果子可拿回）</span>
          <span className="rounded-full bg-white px-3 py-0.5 text-base">已放 {plateCount} 个</span>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2.5 py-1">
          {plateCount === 0 ? (
            <span className="text-sm font-bold text-[#68594B]/65">
              点下面的大果子放进餐盘里喂它吧！
            </span>
          ) : (
            Array.from({ length: plateCount }, (_, idx) => (
              <button
                key={`p-${idx}`}
                type="button"
                onClick={handleTakeBackOne}
                className="animate-pop relative rounded-2xl bg-white/80 p-1.5 shadow-2xs active:scale-90"
              >
                <TokenIllustration iconKey={round.snackKey} size={54} />
                <span className="absolute -right-1.5 -top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-[#388660] text-xs font-extrabold text-white">
                  {idx + 1}
                </span>
              </button>
            ))
          )}
        </div>
      </div>

      {/* Big tactile basket of snacks */}
      {!solved ? (
        <div className="flex flex-wrap items-center justify-center gap-4">
          <button
            type="button"
            disabled={plateCount >= 6}
            onClick={handleFeedOne}
            className="tactile-btn inline-flex items-center gap-3 rounded-3xl border-[#2B241E] bg-[#F6D58E] px-7 py-4 text-xl font-extrabold text-[#2B241E] shadow-sm hover:scale-103 disabled:opacity-45"
          >
            <TokenIllustration iconKey={round.snackKey} size={44} />
            {plateCount >= 6 ? "餐盘装满啦" : "+ 喂 1 个给它！"}
          </button>
          <button
            type="button"
            disabled={plateCount === 0}
            onClick={handleEatNow}
            className="tactile-btn inline-flex items-center gap-2 rounded-3xl border-[#225C3E] bg-[#388660] px-8 py-4 text-xl font-extrabold text-white shadow-sm hover:scale-103 disabled:opacity-40"
          >
            <Sparkles className="h-6 w-6" /> 啊呜开吃！
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => {
            playTapPop();
            startNew();
          }}
          className="animate-pop rounded-full border-2 border-[#2B241E] bg-[#D96B43] px-9 py-4 text-lg font-extrabold text-white shadow-sm active:scale-95"
        >
          再喂一次小恐龙 →
        </button>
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
