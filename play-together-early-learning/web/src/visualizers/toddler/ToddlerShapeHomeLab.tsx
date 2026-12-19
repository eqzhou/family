import { Box, Shapes, Sparkles, Volume2 } from "lucide-react";
import { type ReactElement, useCallback, useEffect, useState } from "react";
import { apiClient } from "../../services/apiClient";
import { speakText, stopSpeaking } from "../../speech/speechBridge";
import { playGentleNudge, playSuccessChime, playTapPop } from "../../speech/soundEffects";
import type { ToddlerTier } from "../../views/ToddlerPlaygroundView";
import { TokenIllustration } from "../SvgIcons";
import { ShapeGlyph } from "./ShapeGlyph";
import { EXTENDED_SHAPES, type ExtendedShapeDef, type PositionId, POSITIONS } from "./toddlerShapeData";
import { shuffleList } from "./toddlerShapeUtils";

interface Props {
  childId: string;
  tier: ToddlerTier;
  onStarEarned: () => void;
}

function CatPositionScene({ pos }: { pos: PositionId }): ReactElement {
  if (pos === "on") {
    return (
      <div className="flex h-[116px] w-[124px] flex-col items-center justify-end">
        <div className="-mb-1.5 z-10"><TokenIllustration iconKey="cat" size={50} /></div>
        <div className="h-3 w-22 rounded-t bg-[#E5B87B] border-2 border-[#2B241E]" />
        <div className="h-10 w-20 rounded-b-lg border-x-2 border-b-2 border-[#2B241E] bg-[#D19A5A]" />
      </div>
    );
  }
  if (pos === "under") {
    return (
      <div className="flex h-[116px] w-[124px] flex-col items-center justify-end">
        <div className="h-3 w-26 rounded bg-[#8C5B2C] border-2 border-[#2B241E]" />
        <div className="flex w-22 items-end justify-between border-x-4 border-[#6B421B] pt-1">
          <div className="mx-auto"><TokenIllustration iconKey="cat" size={48} /></div>
        </div>
      </div>
    );
  }
  if (pos === "inside") {
    return (
      <div className="relative flex h-[116px] w-[124px] flex-col items-center justify-end">
        <div className="absolute bottom-11 h-6 w-22 rounded-t-lg border-2 border-[#2B241E] bg-[#8C5B2C]" />
        <div className="absolute bottom-7 z-10"><TokenIllustration iconKey="cat" size={48} /></div>
        <div className="relative z-20 h-11 w-24 rounded-b-xl border-2 border-[#2B241E] bg-[#D19A5A]" />
      </div>
    );
  }
  if (pos === "outside") {
    return (
      <div className="flex h-[116px] w-[124px] items-end justify-center gap-2 pb-1">
        <div className="h-12 w-12 rounded-lg border-2 border-[#2B241E] bg-[#D19A5A]" />
        <TokenIllustration iconKey="cat" size={48} />
      </div>
    );
  }
  if (pos === "front") {
    return (
      <div className="relative flex h-[116px] w-[124px] items-end justify-center pb-1">
        <div className="h-16 w-20 rounded-xl border-2 border-[#2B241E] bg-[#D19A5A]" />
        <div className="absolute bottom-1 z-20"><TokenIllustration iconKey="cat" size={54} /></div>
      </div>
    );
  }
  return (
    <div className="relative flex h-[116px] w-[124px] items-end justify-center pb-1">
      <div className="absolute bottom-11 z-0"><TokenIllustration iconKey="cat" size={52} /></div>
      <div className="relative z-10 h-15 w-22 rounded-xl border-2 border-[#2B241E] bg-[#D19A5A]" />
    </div>
  );
}

export function ToddlerShapeHomeLab({ childId, tier, onStarEarned }: Props): ReactElement {
  const [subMode, setSubMode] = useState<"shape" | "real_life" | "position">("shape");
  const pool = tier === "2yo" ? EXTENDED_SHAPES.slice(0, 4) : EXTENDED_SHAPES;
  const posPool = tier === "2yo" ? POSITIONS.slice(0, 3) : POSITIONS;
  const [targetShape, setTargetShape] = useState<ExtendedShapeDef>(pool[0]);
  const [doorOrder, setDoorOrder] = useState<ExtendedShapeDef[]>(() => shuffleList(pool));
  const [rotationDeg, setRotationDeg] = useState(0);
  const [scaleFactor, setScaleFactor] = useState(1);
  const [targetPos, setTargetPos] = useState<PositionId>("on");
  const [posChoices, setPosChoices] = useState<PositionId[]>(["on", "inside", "under"]);
  const [wrongCount, setWrongCount] = useState(0);
  const [solved, setSolved] = useState(false);
  const [wins, setWins] = useState(0);
  const [feedback, setFeedback] = useState("");

  const startShapeRound = useCallback((prevId?: string) => {
    const activePool = tier === "2yo" ? EXTENDED_SHAPES.slice(0, 4) : EXTENDED_SHAPES;
    const candidates = activePool.filter((s) => s.id !== prevId);
    const next = candidates[Math.floor(Math.random() * candidates.length)] ?? activePool[0];
    const distractors = shuffleList(activePool.filter((s) => s.id !== next.id)).slice(0, tier === "2yo" ? 3 : 3);
    setTargetShape(next);
    setDoorOrder(shuffleList([next, ...distractors]));
    setRotationDeg(tier === "3.5yo" ? [0, -22, 18, 35][Math.floor(Math.random() * 4)] : 0);
    setScaleFactor(tier === "3.5yo" ? [0.85, 1, 1.1][Math.floor(Math.random() * 3)] : 1);
    setWrongCount(0);
    setSolved(false);
    setFeedback("");
    const msg = subMode === "real_life"
      ? `生活中的【${next.realLifeLabel}】是什么形状呀？`
      : `快帮${next.name}找一模一样的门洞回家（转了方向也认得出哦）！`;
    void speakText(msg, "zh-CN");
  }, [tier, subMode]);

  const startPosRound = useCallback((prevId?: PositionId) => {
    const activePos = tier === "2yo" ? POSITIONS.slice(0, 3) : POSITIONS;
    const cands = activePos.filter((p) => p.id !== prevId);
    const next = cands[Math.floor(Math.random() * cands.length)] ?? activePos[0];
    const others = shuffleList(activePos.filter((p) => p.id !== next.id)).slice(0, 2);
    setTargetPos(next.id);
    setPosChoices(shuffleList([next.id, ...others.map((o) => o.id)]));
    setWrongCount(0);
    setSolved(false);
    setFeedback("");
    void speakText(`哪一只小橘猫${next.promptZh}？点一点！`, "zh-CN");
  }, [tier]);

  useEffect(() => {
    stopSpeaking();
    if (subMode === "position") startPosRound();
    else startShapeRound();
    return () => stopSpeaking();
  }, [subMode, tier, startShapeRound, startPosRound]);

  const handlePickDoor = (door: ExtendedShapeDef) => {
    if (solved) return;
    const attemptNumber = wrongCount + 1;
    if (door.id === targetShape.id) {
      playSuccessChime();
      setSolved(true);
      const nw = wins + 1;
      setWins(nw);
      const msg = `${subMode === "real_life" ? `对啦！${targetShape.realLifeLabel}就是${targetShape.shortLabel}` : `咔哒！${targetShape.shortLabel}回家啦`}${nw % 4 === 0 ? " 🎉 连续 4 轮图形小达人！" : "！"}`;
      setFeedback(msg);
      onStarEarned();
      void speakText(msg, "zh-CN");
      apiClient.recordMathLabPracticeSafe(childId, { skillId: "toddler_shape", correct: true, attemptNumber, detailNote: `${subMode}_${door.id}` });
    } else {
      playGentleNudge();
      setWrongCount(attemptNumber);
      setFeedback(`那是${door.shortLabel}哦，再找找${targetShape.shortLabel}的门洞吧！`);
      apiClient.recordMathLabPracticeSafe(childId, { skillId: "toddler_shape", correct: false, attemptNumber, detailNote: `miss_${targetShape.id}` });
    }
  };

  const handlePickPosition = (picked: PositionId) => {
    if (solved) return;
    const attemptNumber = wrongCount + 1;
    const targetMeta = posPool.find((p) => p.id === targetPos) ?? POSITIONS[0];
    if (picked === targetPos) {
      playSuccessChime();
      setSolved(true);
      setWins((w) => w + 1);
      const msg = `找对啦！小橘猫${targetMeta.promptZh}！`;
      setFeedback(msg);
      onStarEarned();
      void speakText(msg, "zh-CN");
      // Distinct skill_id for spatial position tracking
      apiClient.recordMathLabPracticeSafe(childId, { skillId: "toddler_position", correct: true, attemptNumber, detailNote: `pos_${picked}` });
    } else {
      playGentleNudge();
      setWrongCount(attemptNumber);
      setFeedback(`再仔细看盒子和小猫的位置关系：找【${targetMeta.label}】的那一只！`);
      apiClient.recordMathLabPracticeSafe(childId, { skillId: "toddler_position", correct: false, attemptNumber, detailNote: `miss_pos_${targetPos}` });
    }
  };

  const posMeta = POSITIONS.find((p) => p.id === targetPos) ?? POSITIONS[0];

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="flex flex-wrap items-center justify-center gap-2">
        {([
          ["shape", "7 图形找家", Shapes],
          ["real_life", "实物配图形", Shapes],
          ["position", "6 方位躲猫猫", Box],
        ] as const).map(([key, label, Icon]) => (
          <button key={key} type="button" onClick={() => { playTapPop(); setSubMode(key); }} className={`tactile-btn inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-extrabold ${subMode === key ? "border-[#2B241E] bg-[#F6D58E]" : "border-[#2B241E]/22 bg-[#FFFDF8] text-[#68594B]"}`}>
            <Icon className="h-3.5 w-3.5" /> {label}
          </button>
        ))}
        {wins > 0 && <span className="rounded-full bg-[#DDF2E5] px-2.5 py-1 text-xs font-extrabold text-[#225C3E]">已通关 {wins} 轮</span>}
      </div>

      {subMode === "position" ? (
        <div className="flex w-full flex-col items-center gap-4 rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] p-5">
          <div className="flex items-center gap-2">
            <span className="text-lg font-extrabold text-[#2B241E]">哪只小橘猫{posMeta.promptZh}？</span>
            <button type="button" aria-label="再听一遍" onClick={() => void speakText(`哪只小橘猫${posMeta.promptZh}`, "zh-CN")} className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-[#2B241E] bg-[#F6D58E]">
              <Volume2 className="h-4 w-4" />
            </button>
          </div>
          <div className="grid w-full max-w-2xl grid-cols-1 gap-3 sm:grid-cols-3">
            {posChoices.map((posId) => (
              <button
                key={posId}
                type="button"
                disabled={solved}
                onClick={() => handlePickPosition(posId)}
                className={`flex flex-col items-center justify-center rounded-3xl border-2 p-4 transition ${
                  solved && posId === targetPos ? "scale-103 border-[#388660] bg-[#EBF7F0]" : "border-[#2B241E] bg-[#FAF6EE] hover:bg-[#FFF9EB]"
                }`}
              >
                <CatPositionScene pos={posId} />
                <span className="mt-2 rounded-full bg-white px-3 py-0.5 text-xs font-extrabold text-[#2B241E]">点这张图</span>
              </button>
            ))}
          </div>
          {solved && (
            <button type="button" onClick={() => { playTapPop(); startPosRound(targetPos); }} className="animate-pop rounded-full border-2 border-[#2B241E] bg-[#D96B43] px-7 py-2.5 text-base font-extrabold text-white">
              再玩一次躲猫猫 →
            </button>
          )}
        </div>
      ) : (
        <div className="flex w-full flex-col items-center gap-4 rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] p-5">
          <div className="flex items-center gap-2 text-center">
            <span className="text-lg font-extrabold text-[#2B241E]">
              {subMode === "real_life" ? `【${targetShape.realLifeLabel}】是什么形状？` : `帮【${targetShape.shortLabel}】找相同的门洞！`}
            </span>
            <button type="button" aria-label="再听一遍" onClick={() => void speakText(subMode === "real_life" ? `${targetShape.realLifeLabel}是什么形状？` : `帮${targetShape.shortLabel}找门洞`, "zh-CN")} className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-[#2B241E] bg-[#F6D58E]">
              <Volume2 className="h-4 w-4" />
            </button>
          </div>
          <div className="animate-pop rounded-3xl bg-[#FEF6E0] p-4 shadow-xs">
            {subMode === "real_life" ? (
              <div className="flex h-22 w-22 flex-col items-center justify-center gap-1">
                <span className="text-5xl" role="img" aria-label={targetShape.realLifeLabel}>{targetShape.realLifeEmoji}</span>
                <span className="text-xs font-extrabold text-[#68594B]">{targetShape.realLifeLabel}</span>
              </div>
            ) : (
              <ShapeGlyph shape={targetShape.id} fill={targetShape.fill} size={90} rotateDeg={rotationDeg} scaleFactor={scaleFactor} />
            )}
          </div>
          <div className="grid w-full max-w-lg grid-cols-2 gap-3 sm:grid-cols-4">
            {doorOrder.map((door) => {
              const matched = solved && door.id === targetShape.id;
              return (
                <button key={door.id} type="button" disabled={solved} onClick={() => handlePickDoor(door)} className={`flex flex-col items-center gap-2 rounded-3xl border-2 p-3.5 transition ${matched ? "scale-105 border-[#388660] bg-[#EBF7F0]" : "border-[#2B241E]/25 bg-[#FAF6EE] hover:border-[#2B241E]"}`}>
                  <ShapeGlyph shape={door.id} fill={door.fill} size={62} outlineOnly={!matched && subMode === "shape"} />
                  <span className="text-xs font-extrabold text-[#2B241E]">{door.shortLabel}</span>
                </button>
              );
            })}
          </div>
          {solved && (
            <button type="button" onClick={() => { playTapPop(); startShapeRound(targetShape.id); }} className="animate-pop rounded-full border-2 border-[#2B241E] bg-[#D96B43] px-7 py-2.5 text-base font-extrabold text-white">
              下一个图形 →
            </button>
          )}
        </div>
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
