import { Sparkles, Volume2 } from "lucide-react";
import { type DragEvent, type ReactElement, useCallback, useEffect, useState } from "react";
import { apiClient } from "../../services/apiClient";
import { speakText, stopSpeaking } from "../../speech/speechBridge";
import { playFanfare, playGentleNudge, playMarimbaStep, playTapPop } from "../../speech/soundEffects";
import type { ToddlerTier } from "../../views/ToddlerPlaygroundView";
import { TokenIllustration } from "../SvgIcons";

interface Props {
  childId: string;
  tier: ToddlerTier;
  onStarEarned: () => void;
}

const ANIMALS = [
  { key: "dino", name: "小恐龙", isEmoji: false },
  { key: "rabbit", name: "小兔兔", isEmoji: false },
  { key: "bear", name: "小棕熊", isEmoji: false },
  { key: "elephant", name: "小象宝宝", isEmoji: true },
] as const;

const SNACKS = [
  { key: "strawberry", name: "颗草莓" },
  { key: "apple", name: "个红苹果" },
  { key: "banana", name: "根香蕉" },
  { key: "egg", name: "个鸡蛋" },
] as const;

interface FeedRound {
  target: number;
  snackKey: string;
  snackName: string;
  animalIdx: number;
  secondAnimalIdx: number;
}

function buildRound(tier: ToddlerTier, fairMode: boolean): FeedRound {
  const snack = SNACKS[Math.floor(Math.random() * SNACKS.length)] ?? SNACKS[0];
  const animalIdx = Math.floor(Math.random() * ANIMALS.length);
  const secondAnimalIdx = (animalIdx + 1 + Math.floor(Math.random() * (ANIMALS.length - 1))) % ANIMALS.length;
  const maxTarget = fairMode ? (tier === "2yo" ? 2 : 4) : tier === "2yo" ? 3 : 5;
  const target = Math.floor(Math.random() * maxTarget) + 1;
  return { target, snackKey: snack.key, snackName: snack.name, animalIdx, secondAnimalIdx };
}

function AnimalBadge({ index, size = 96 }: { index: number; size?: number }): ReactElement {
  const animal = ANIMALS[index] ?? ANIMALS[0];
  if (animal.isEmoji) {
    return (
      <div
        className="grid place-items-center rounded-full border-2 border-[#2B241E]/20 bg-[#EBF3FA]"
        style={{ width: size, height: size, fontSize: Math.round(size * 0.62) }}
        aria-label={animal.name}
      >
        🐘
      </div>
    );
  }
  return <TokenIllustration iconKey={animal.key} size={size} />;
}

export function ToddlerFeedDinoLab({ childId, tier, onStarEarned }: Props): ReactElement {
  const [fairMode, setFairMode] = useState(false);
  const [round, setRound] = useState<FeedRound>(() => buildRound(tier, false));
  const [plateA, setPlateA] = useState(0);
  const [plateB, setPlateB] = useState(0);
  const [crunchKey, setCrunchKey] = useState(0);
  const [wrongCount, setWrongCount] = useState(0);
  const [solved, setSolved] = useState(false);
  const [roundWins, setRoundWins] = useState(0);
  const [feedback, setFeedback] = useState("");
  const animal = ANIMALS[round.animalIdx] ?? ANIMALS[0];
  const friend = ANIMALS[round.secondAnimalIdx] ?? ANIMALS[1];

  const startNew = useCallback((nextTier: ToddlerTier, nextFair: boolean) => {
    const r = buildRound(nextTier, nextFair);
    setRound(r);
    setPlateA(0);
    setPlateB(0);
    setWrongCount(0);
    setSolved(false);
    setFeedback("");
    const mainName = ANIMALS[r.animalIdx].name;
    const friendName = ANIMALS[r.secondAnimalIdx].name;
    void speakText(
      nextFair
        ? `公平分喂！请给 ${mainName} 和 ${friendName} 每只都喂 ${r.target} ${r.snackName}！`
        : `${mainName}肚子饿啦！拖或点 ${r.target} ${r.snackName}喂进嘴巴！`,
      "zh-CN",
    );
  }, []);

  useEffect(() => {
    startNew(tier, fairMode);
    return () => stopSpeaking();
  }, [tier, fairMode, startNew]);

  const feedTarget = (who: "A" | "B") => {
    if (solved) return;
    if (who === "A" && plateA < 6) {
      setPlateA((c) => c + 1);
      setCrunchKey((k) => k + 1);
      playMarimbaStep(plateA);
      void speakText(String(plateA + 1), "zh-CN");
    } else if (who === "B" && plateB < 6) {
      setPlateB((c) => c + 1);
      setCrunchKey((k) => k + 1);
      playMarimbaStep(plateB);
      void speakText(String(plateB + 1), "zh-CN");
    }
  };

  const handleDropTo = (who: "A" | "B", e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    feedTarget(who);
  };

  const handleEatNow = () => {
    if (solved) return;
    const attemptNumber = wrongCount + 1;
    const ok = fairMode ? plateA === round.target && plateB === round.target : plateA === round.target;
    if (ok) {
      playFanfare();
      setSolved(true);
      setCrunchKey((k) => k + 1);
      const wins = roundWins + 1;
      setRoundWins(wins);
      const cheer = wins % 3 === 0 ? " 🎉 连续喂饱 3 轮小动物，超级喂养师！" : "";
      const msg = fairMode
        ? `啊呜啊呜！每只动物都正好吃到 ${round.target} ${round.snackName}，超公平！${cheer}`
        : `啊呜啊呜！${animal.name}正好吃光 ${round.target} ${round.snackName}，真香！${cheer}`;
      setFeedback(msg);
      onStarEarned();
      void speakText(msg, "zh-CN");
      apiClient.recordMathLabPracticeSafe(childId, { skillId: "toddler_feed", correct: true, attemptNumber, detailNote: fairMode ? `fair_${round.target}` : `fed_${round.target}_${animal.key}` });
    } else {
      playGentleNudge();
      setWrongCount(attemptNumber);
      const msg = fairMode
        ? `再数数哦！${animal.name}有 ${plateA} 个，${friend.name}有 ${plateB} 个，每只都要正好 ${round.target} 个！`
        : plateA < round.target
          ? `只有 ${plateA} 个，还没吃饱哦，再喂几个！`
          : `放多啦（${plateA} 个），点一下果子拿回几个！`;
      setFeedback(msg);
      void speakText(msg, "zh-CN");
      apiClient.recordMathLabPracticeSafe(childId, { skillId: "toddler_feed", correct: false, attemptNumber });
    }
  };

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="flex flex-wrap items-center justify-center gap-2">
        <button type="button" onClick={() => setFairMode(false)} className={`rounded-full border px-3.5 py-1 text-xs font-extrabold ${!fairMode ? "border-[#2B241E] bg-[#DCEAF7] text-[#204E7A]" : "border-[#2B241E]/25 bg-white"}`}>
          单只喂食（4 只动物轮换）
        </button>
        <button type="button" onClick={() => setFairMode(true)} className={`rounded-full border px-3.5 py-1 text-xs font-extrabold ${fairMode ? "border-[#2B241E] bg-[#DCEAF7] text-[#204E7A]" : "border-[#2B241E]/25 bg-white"}`}>
          两只动物公平分喂
        </button>
        {roundWins > 0 && (
          <span className="rounded-full bg-[#DDF2E5] px-3 py-1 text-xs font-extrabold text-[#225C3E]">
            已喂饱 {roundWins} 轮
          </span>
        )}
      </div>

      <div className="flex w-full max-w-xl flex-col items-center gap-3 rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] p-4 sm:p-5">
        <div className="flex items-center gap-2 text-center">
          <span className="text-lg font-extrabold text-[#2B241E]">
            {fairMode
              ? `给两只小动物各喂 ${round.target} ${round.snackName}！`
              : `${animal.name}想吃 ${round.target} ${round.snackName}！`}
          </span>
          <button type="button" aria-label="再听一遍" onClick={() => void speakText(fairMode ? `两只动物每只喂 ${round.target} ${round.snackName}` : `${animal.name}想吃 ${round.target} ${round.snackName}`, "zh-CN")} className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-[#2B241E] bg-[#F6D58E]">
            <Volume2 className="h-4 w-4" />
          </button>
        </div>

        {/* Hide always-green dots in 3.5yo listening mode */}
        {tier === "2yo" && !fairMode && (
          <div className="flex items-center gap-1.5" aria-label="数量圆点提示">
            {Array.from({ length: round.target }, (_, i) => (
              <span key={i} className={`h-4 w-4 rounded-full border-2 border-[#2B241E] ${i < plateA ? (plateA > round.target ? "bg-[#D96B43]" : "bg-[#388660]") : "bg-white"}`} />
            ))}
          </div>
        )}

        <div className={`grid w-full gap-3 ${fairMode ? "grid-cols-2" : "grid-cols-1"}`}>
          {(fairMode ? (["A", "B"] as const) : (["A"] as const)).map((who) => {
            const count = who === "A" ? plateA : plateB;
            const aIdx = who === "A" ? round.animalIdx : round.secondAnimalIdx;
            const name = ANIMALS[aIdx].name;
            return (
              <div
                key={who}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => handleDropTo(who, e)}
                onClick={() => feedTarget(who)}
                className={`flex flex-col items-center gap-2 rounded-3xl border-2 border-dashed p-3 transition cursor-pointer ${
                  solved ? "border-[#388660] bg-[#EBF7F0]" : "border-[#388660]/55 bg-[#F2FBF6] hover:bg-[#E7F8EE]"
                }`}
              >
                <div key={`anim-${who}-${crunchKey}`} className={solved ? "animate-bounce" : "animate-pop"}>
                  <AnimalBadge index={aIdx} size={fairMode ? 76 : 100} />
                </div>
                <span className="text-xs font-extrabold text-[#225C3E]">
                  {solved ? `啊呜吃光啦！（${count}）` : `${name}的嘴巴（点/拖喂入：${count}）`}
                </span>
                <div className="flex min-h-[42px] flex-wrap justify-center gap-1">
                  {!solved && Array.from({ length: count }, (_, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        playTapPop();
                        if (who === "A") setPlateA((c) => Math.max(0, c - 1));
                        else setPlateB((c) => Math.max(0, c - 1));
                      }}
                      className="animate-pop rounded-xl bg-white/80 p-1"
                    >
                      <TokenIllustration iconKey={round.snackKey} size={32} />
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        {!solved && (
          <div
            draggable
            onDragStart={(e) => e.dataTransfer.setData("text/plain", round.snackKey)}
            className="flex cursor-grab items-center gap-2 rounded-2xl border-2 border-[#2B241E] bg-[#F6D58E] px-4 py-2 text-xs font-extrabold text-[#2B241E] active:cursor-grabbing"
            onClick={() => feedTarget("A")}
          >
            <TokenIllustration iconKey={round.snackKey} size={34} />
            拖我进动物嘴巴（或直接点上面盘子）！
          </div>
        )}
      </div>

      {!solved ? (
        <button type="button" disabled={plateA === 0 && plateB === 0} onClick={handleEatNow} className="tactile-btn inline-flex items-center gap-2 rounded-3xl border-[#225C3E] bg-[#388660] px-8 py-3.5 text-lg font-extrabold text-white disabled:opacity-40">
          <Sparkles className="h-5 w-5" /> 啊呜开吃！
        </button>
      ) : (
        <button type="button" onClick={() => { playTapPop(); startNew(tier, fairMode); }} className="animate-pop rounded-full border-2 border-[#2B241E] bg-[#D96B43] px-9 py-3.5 text-lg font-extrabold text-white">
          再喂下一只小动物 →
        </button>
      )}

      {feedback && (
        <div className={`animate-pop flex items-center gap-2 rounded-2xl px-5 py-3 text-center text-sm font-extrabold ${solved ? "bg-[#EBF7F0] text-[#388660]" : "bg-[#FFF5EE] text-[#D96B43]"}`}>
          <Sparkles className="h-4 w-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}
    </div>
  );
}
