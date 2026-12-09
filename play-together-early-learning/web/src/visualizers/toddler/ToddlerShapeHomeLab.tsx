import { Box, Shapes, Sparkles, Volume2 } from "lucide-react";
import { type ReactElement, useCallback, useEffect, useState } from "react";
import { apiClient } from "../../services/apiClient";
import { speakText, stopSpeaking } from "../../speech/speechBridge";
import { playGentleNudge, playSuccessChime, playTapPop } from "../../speech/soundEffects";
import { TokenIllustration } from "../SvgIcons";
import { ShapeGlyph, type ShapeId } from "./ShapeGlyph";

interface Props {
  childId: string;
  onStarEarned: () => void;
}

interface ShapeDef {
  id: ShapeId;
  name: string;
  shortLabel: string;
  fill: string;
}

const SHAPES: ShapeDef[] = [
  { id: "circle", name: "圆圆的圆形", shortLabel: "圆形", fill: "#E04F44" },
  { id: "square", name: "方方的正方形", shortLabel: "正方形", fill: "#3578B8" },
  { id: "triangle", name: "尖尖的三角形", shortLabel: "三角形", fill: "#388660" },
  { id: "star", name: "闪闪的五角星", shortLabel: "五角星", fill: "#F2B01E" },
];

type PositionId = "on" | "inside";

export function ToddlerShapeHomeLab({ childId, onStarEarned }: Props): ReactElement {
  const [subMode, setSubMode] = useState<"shape" | "position">("shape");
  const [targetShape, setTargetShape] = useState<ShapeDef>(
    () => SHAPES[Math.floor(Math.random() * SHAPES.length)] ?? SHAPES[0],
  );
  const [targetPos, setTargetPos] = useState<PositionId>("on");
  const [posOrder, setPosOrder] = useState<[PositionId, PositionId]>(["on", "inside"]);
  const [solved, setSolved] = useState(false);
  const [feedback, setFeedback] = useState("");

  const startShapeRound = useCallback(() => {
    const next = SHAPES[Math.floor(Math.random() * SHAPES.length)] ?? SHAPES[0];
    setTargetShape(next);
    setSolved(false);
    setFeedback("");
    void speakText(`快帮${next.name}宝宝找到和它一模一样的门洞回家吧！`, "zh-CN");
  }, []);

  const startPosRound = useCallback(() => {
    const next: PositionId = Math.random() >= 0.5 ? "on" : "inside";
    const order: [PositionId, PositionId] = Math.random() >= 0.5 ? ["on", "inside"] : ["inside", "on"];
    setTargetPos(next);
    setPosOrder(order);
    setSolved(false);
    setFeedback("");
    void speakText(
      next === "on"
        ? "小橘猫藏在哪张图里是坐在盒子的【上面】呢？点一点！"
        : "小橘猫藏在哪张图里是躲在盒子的【里面】呢？点一点！",
      "zh-CN",
    );
  }, []);

  useEffect(() => {
    stopSpeaking();
    if (subMode === "shape") {
      startShapeRound();
    } else {
      startPosRound();
    }
    return () => stopSpeaking();
  }, [subMode, startShapeRound, startPosRound]);

  const handlePickDoor = (door: ShapeDef) => {
    if (solved) return;
    if (door.id === targetShape.id) {
      playSuccessChime();
      setSolved(true);
      const msg = `咔哒！${targetShape.name}宝宝正好钻进自己的小屋回家啦！`;
      setFeedback(msg);
      onStarEarned();
      void speakText(msg, "zh-CN");
      apiClient.recordMathLabPracticeSafe(childId, {
        skillId: "toddler_shape",
        correct: true,
        detailNote: door.id,
      });
    } else {
      playGentleNudge();
      const msg = `哎呀卡住啦！那是${door.name}的门，再找找${targetShape.name}的洞洞吧！`;
      setFeedback(msg);
      void speakText(msg, "zh-CN");
    }
  };

  const handlePickPosition = (picked: PositionId) => {
    if (solved) return;
    if (picked === targetPos) {
      playSuccessChime();
      setSolved(true);
      const msg =
        targetPos === "on"
          ? "找对啦！这只小橘猫稳稳地坐在盒子的【上面】！"
          : "找对啦！这只小橘猫偷偷钻进了盒子的【里面】！";
      setFeedback(msg);
      onStarEarned();
      void speakText(msg, "zh-CN");
      apiClient.recordMathLabPracticeSafe(childId, {
        skillId: "toddler_shape",
        correct: true,
        detailNote: `pos_${picked}`,
      });
    } else {
      playGentleNudge();
      const msg =
        targetPos === "on"
          ? "这只在盒子里面哦，找找高高坐在盒子【上面】的那一只！"
          : "这只在盒子上面哦，找找藏在盒子【里面】的那一只！";
      setFeedback(msg);
      void speakText(msg, "zh-CN");
    }
  };

  return (
    <div className="flex flex-col items-center gap-5">
      <div className="flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          onClick={() => {
            playTapPop();
            setSubMode("shape");
          }}
          className={`tactile-btn inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-extrabold sm:text-sm ${
            subMode === "shape"
              ? "border-[#2B241E] bg-[#F6D58E] text-[#2B241E]"
              : "border-[#2B241E]/22 bg-[#FFFDF8] text-[#68594B]"
          }`}
        >
          <Shapes className="h-4 w-4 text-[#2F72B0]" /> 图形宝宝找回家
        </button>
        <button
          type="button"
          onClick={() => {
            playTapPop();
            setSubMode("position");
          }}
          className={`tactile-btn inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-extrabold sm:text-sm ${
            subMode === "position"
              ? "border-[#2B241E] bg-[#F6D58E] text-[#2B241E]"
              : "border-[#2B241E]/22 bg-[#FFFDF8] text-[#68594B]"
          }`}
        >
          <Box className="h-4 w-4 text-[#D96B43]" /> 小猫躲猫猫（上面 / 里面）
        </button>
      </div>

      {subMode === "shape" ? (
        <div className="flex w-full flex-col items-center gap-5 rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] p-5 sm:p-6">
          <div className="flex items-center gap-3">
            <span className="text-lg font-extrabold text-[#2B241E]">
              帮【{targetShape.name}】找一模一样的门洞！
            </span>
            <button
              type="button"
              aria-label="再听一遍"
              onClick={() =>
                void speakText(`快帮${targetShape.name}宝宝找到和它一样的门洞回家！`, "zh-CN")
              }
              className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-[#2B241E] bg-[#F6D58E]"
            >
              <Volume2 className="h-4 w-4" />
            </button>
          </div>

          <div className="animate-pop rounded-3xl bg-[#FEF6E0] p-4 shadow-xs">
            <ShapeGlyph shape={targetShape.id} fill={targetShape.fill} size={92} />
          </div>

          <div className="grid w-full max-w-lg grid-cols-2 gap-3.5 sm:grid-cols-4">
            {SHAPES.map((door) => {
              const matched = solved && door.id === targetShape.id;
              return (
                <button
                  key={door.id}
                  type="button"
                  disabled={solved}
                  onClick={() => handlePickDoor(door)}
                  className={`flex flex-col items-center gap-2 rounded-3xl border-2 p-4 transition active:scale-95 ${
                    matched
                      ? "scale-105 border-[#388660] bg-[#EBF7F0]"
                      : "border-[#2B241E]/25 bg-[#FAF6EE] hover:border-[#2B241E]"
                  }`}
                >
                  <ShapeGlyph
                    shape={door.id}
                    fill={door.fill}
                    size={68}
                    outlineOnly={!matched}
                  />
                  <span className="text-xs font-extrabold text-[#2B241E]">
                    {door.shortLabel}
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
                startShapeRound();
              }}
              className="animate-pop rounded-full border-2 border-[#2B241E] bg-[#D96B43] px-7 py-3 text-base font-extrabold text-white"
            >
              下一个图形宝宝 →
            </button>
          )}
        </div>
      ) : (
        <div className="flex w-full flex-col items-center gap-5 rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] p-5 sm:p-6">
          <div className="flex items-center gap-3">
            <span className="text-lg font-extrabold text-[#2B241E]">
              哪一只小橘猫在盒子的【{targetPos === "on" ? "上面" : "里面"}】？
            </span>
            <button
              type="button"
              aria-label="再听一遍"
              onClick={() =>
                void speakText(
                  `哪一只小橘猫在盒子的${targetPos === "on" ? "上面" : "里面"}？点一点！`,
                  "zh-CN",
                )
              }
              className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-[#2B241E] bg-[#F6D58E]"
            >
              <Volume2 className="h-4 w-4" />
            </button>
          </div>

          <div className="grid w-full max-w-lg grid-cols-1 gap-4 sm:grid-cols-2">
            {posOrder.map((posKind) => (
              <button
                key={posKind}
                type="button"
                disabled={solved}
                onClick={() => handlePickPosition(posKind)}
                className={`flex flex-col items-center justify-center rounded-3xl border-2 p-6 transition active:scale-95 ${
                  solved && targetPos === posKind
                    ? "scale-103 border-[#388660] bg-[#EBF7F0]"
                    : "border-[#2B241E] bg-[#FAF6EE] hover:bg-[#FFF9EB]"
                }`}
              >
                {posKind === "on" ? (
                  <div className="flex h-[142px] w-[136px] flex-col items-center justify-end">
                    <div className="-mb-1.5 z-10">
                      <TokenIllustration iconKey="cat" size={68} />
                    </div>
                    <div className="h-3.5 w-28 rounded-t-lg border-2 border-[#2B241E] bg-[#E5B87B]" />
                    <div className="flex h-12 w-26 items-center justify-center rounded-b-xl border-x-2 border-b-2 border-[#2B241E] bg-[#D19A5A] text-[11px] font-extrabold text-[#5A3918]">
                      封闭纸盒
                    </div>
                  </div>
                ) : (
                  <div className="relative flex h-[142px] w-[136px] flex-col items-center justify-end">
                    <div className="absolute bottom-14 h-7 w-26 rounded-t-xl border-2 border-[#2B241E] bg-[#8C5B2C]" />
                    <div className="absolute bottom-8 z-10">
                      <TokenIllustration iconKey="cat" size={64} />
                    </div>
                    <div className="relative z-20 flex h-14 w-28 items-center justify-center rounded-b-xl rounded-t-xs border-2 border-[#2B241E] bg-[#D19A5A] shadow-xs">
                      <span className="rounded bg-[#FFFDF8]/75 px-2 py-0.5 text-[11px] font-extrabold text-[#5A3918]">
                        敞口盒子
                      </span>
                    </div>
                  </div>
                )}
                <span className="mt-3 rounded-full bg-white px-4 py-1 text-sm font-extrabold text-[#2B241E]">
                  点这张图
                </span>
              </button>
            ))}
          </div>

          {solved && (
            <button
              type="button"
              onClick={() => {
                playTapPop();
                startPosRound();
              }}
              className="animate-pop rounded-full border-2 border-[#2B241E] bg-[#D96B43] px-7 py-3 text-base font-extrabold text-white"
            >
              再玩一次躲猫猫 →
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
