import { Eye, RotateCcw, Sparkles, Volume2 } from "lucide-react";
import { type ReactElement, useEffect, useState } from "react";
import { apiClient } from "../../services/apiClient";
import { speakText, stopSpeaking } from "../../speech/speechBridge";
import {
  playFanfare,
  playGentleNudge,
  playMarimbaStep,
  playTapPop,
} from "../../speech/soundEffects";

interface Props {
  childId: string;
  onStarEarned: () => void;
}

interface SymmetryTemplate {
  id: string;
  title: string;
  colorHex: string;
  accentHex: string;
  // 5 rows x 3 left columns: 0 = empty, 1 = primary color, 2 = accent color
  leftHalf: number[][];
}

const TEMPLATES: SymmetryTemplate[] = [
  {
    id: "butterfly",
    title: "🦋 彩色蝴蝶",
    colorHex: "#E46C9A",
    accentHex: "#F2B01E",
    leftHalf: [
      [1, 1, 0],
      [1, 2, 1],
      [0, 1, 1],
      [1, 2, 1],
      [1, 0, 0],
    ],
  },
  {
    id: "heart",
    title: "❤️ 暖心小红心",
    colorHex: "#E04F44",
    accentHex: "#F6D58E",
    leftHalf: [
      [0, 1, 0],
      [1, 2, 1],
      [1, 1, 1],
      [0, 1, 1],
      [0, 0, 1],
    ],
  },
  {
    id: "tree",
    title: "🌲 森林小松树",
    colorHex: "#388660",
    accentHex: "#D96B43",
    leftHalf: [
      [0, 0, 1],
      [0, 1, 1],
      [1, 1, 1],
      [0, 1, 1],
      [0, 0, 2],
    ],
  },
  {
    id: "crown",
    title: "👑 魔法小皇冠",
    colorHex: "#F2B01E",
    accentHex: "#3578B8",
    leftHalf: [
      [1, 0, 1],
      [1, 1, 1],
      [1, 2, 1],
      [1, 1, 1],
      [0, 0, 0],
    ],
  },
  {
    id: "rocket",
    title: "🚀 探索小火箭",
    colorHex: "#3578B8",
    accentHex: "#D96B43",
    leftHalf: [
      [0, 0, 2],
      [0, 1, 1],
      [0, 1, 2],
      [1, 1, 1],
      [2, 0, 2],
    ],
  },
];

function emptyRightGrid(): boolean[][] {
  return Array.from({ length: 5 }, () => [false, false, false]);
}

export function SymmetryLab({ childId, onStarEarned }: Props): ReactElement {
  const [tplIdx, setTplIdx] = useState(0);
  const [painted, setPainted] = useState<boolean[][]>(() => emptyRightGrid());
  const [showHint, setShowHint] = useState(false);
  const [solved, setSolved] = useState(false);
  const [isErrorTip, setIsErrorTip] = useState(false);
  const [feedback, setFeedback] = useState(
    "中间虚线是魔法镜子！照着左边的图案，点右边对称的格子画出另一半吧！",
  );

  const tpl = TEMPLATES[tplIdx] ?? TEMPLATES[0];

  useEffect(() => {
    void speakText(
      `我们来画${tpl.title.replace(/^[^\u4e00-\u9fa5]+/, "")}！照着左边的样子，在镜子右边点出对称的另一半吧！`,
      "zh-CN",
    );
    return () => stopSpeaking();
  }, [tpl.title]);

  const selectTemplate = (idx: number) => {
    playTapPop();
    setTplIdx(idx);
    setPainted(emptyRightGrid());
    setShowHint(false);
    setSolved(false);
    setIsErrorTip(false);
    setFeedback("照着镜子左边的格子，在右边对称的位置点亮它们吧！");
  };

  const handleToggleRightCell = (r: number, c: number) => {
    if (solved) return;
    // Mirror column on left half: col 0 on right mirrors col 2 on left; col 2 mirrors col 0
    const mirrorLeftVal = tpl.leftHalf[r]?.[2 - c] ?? 0;
    const next = painted.map((row, ri) =>
      ri === r ? row.map((v, ci) => (ci === c ? !v : v)) : row,
    );
    setPainted(next);

    if (next[r]?.[c]) {
      if (mirrorLeftVal > 0) {
        playMarimbaStep(r + c);
        if (isErrorTip) {
          setIsErrorTip(false);
          setFeedback("照着镜子左边的格子，继续点亮对称的另一半吧！");
        }
      } else {
        playGentleNudge();
        setIsErrorTip(true);
        const errMsg = "咦，照镜子看看左边对应的位置，那里是空白的哦，再点一下可以擦掉！";
        setFeedback(errMsg);
        void speakText(errMsg, "zh-CN");
      }
    } else {
      playTapPop();
      if (isErrorTip) {
        setIsErrorTip(false);
        setFeedback("擦掉啦！照着镜子左边的格子继续画吧！");
      }
    }

    // Check full mirror symmetry match
    let allMatch = true;
    for (let rr = 0; rr < 5; rr += 1) {
      for (let cc = 0; cc < 3; cc += 1) {
        const shouldFill = (tpl.leftHalf[rr]?.[2 - cc] ?? 0) > 0;
        if (Boolean(next[rr]?.[cc]) !== shouldFill) {
          allMatch = false;
          break;
        }
      }
      if (!allMatch) break;
    }

    if (allMatch) {
      playFanfare();
      setSolved(true);
      const cleanTitle = tpl.title.replace(/^[^\u4e00-\u9fa5]+/, "");
      const msg = `哇！左右完全对称，你把${cleanTitle}画得一模一样，真厉害！`;
      setFeedback(msg);
      onStarEarned();
      void speakText(msg, "zh-CN");
      apiClient.recordMathLabPracticeSafe(childId, {
        skillId: "symmetry_mirror",
        correct: true,
        detailNote: tpl.id,
      });
    }
  };

  return (
    <div className="flex flex-col items-center gap-5">
      <div className="flex flex-wrap items-center justify-center gap-2">
        {TEMPLATES.map((item, idx) => (
          <button
            key={item.id}
            type="button"
            onClick={() => selectTemplate(idx)}
            className={`rounded-full border-2 border-[#2B241E] px-3.5 py-1.5 text-xs font-extrabold sm:text-sm ${
              tplIdx === idx ? "bg-[#F6D58E]" : "bg-[#FFFDF8]"
            }`}
          >
            {item.title}
          </button>
        ))}
        <button
          type="button"
          aria-label="听玩法"
          onClick={() =>
            void speakText("中间虚线是魔法镜子！在右边点出和左边完全对称的格子！", "zh-CN")
          }
          className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-[#2B241E] bg-[#FEF6E0]"
        >
          <Volume2 className="h-4 w-4" />
        </button>
      </div>

      <div className="flex w-full max-w-full flex-col items-center gap-4 rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] p-3.5 pt-7 sm:p-6 sm:pt-8">
        <div className="w-full overflow-x-auto pb-1">
          <div className="relative mx-auto flex w-fit items-stretch gap-2 sm:gap-2.5">
            {/* Left reference half */}
            <div className="grid grid-cols-3 gap-1 sm:gap-1.5">
              {tpl.leftHalf.map((row, r) =>
                row.map((val, c) => (
                  <div
                    key={`L-${r}-${c}`}
                    className="h-9 w-9 rounded-lg border-2 border-[#2B241E]/20 sm:h-13 sm:w-13 sm:rounded-xl"
                    style={{
                      backgroundColor:
                        val === 1 ? tpl.colorHex : val === 2 ? tpl.accentHex : "#FAF6EE",
                    }}
                  />
                )),
              )}
            </div>

            {/* Center mirror axis flush top-to-bottom */}
            <div className="relative flex flex-col items-center self-stretch px-0.5 sm:px-1">
              <span className="absolute -top-5 whitespace-nowrap rounded-full bg-[#FFF5EE] px-1.5 py-0.5 text-[10px] font-extrabold text-[#D96B43]">
                镜子
              </span>
              <div className="h-full w-0 border-l-4 border-dashed border-[#D96B43]" />
            </div>

            {/* Right interactive half */}
            <div className="grid grid-cols-3 gap-1 sm:gap-1.5">
              {Array.from({ length: 5 }, (_, r) =>
                Array.from({ length: 3 }, (_, c) => {
                  const mirrorVal = tpl.leftHalf[r]?.[2 - c] ?? 0;
                  const isOn = Boolean(painted[r]?.[c]);
                  const fill =
                    mirrorVal === 1 ? tpl.colorHex : mirrorVal === 2 ? tpl.accentHex : "#B8AA99";
                  return (
                    <button
                      key={`R-${r}-${c}`}
                      type="button"
                      onClick={() => handleToggleRightCell(r, c)}
                      className={`h-9 w-9 rounded-lg border-2 transition active:scale-90 sm:h-13 sm:w-13 sm:rounded-xl ${
                        isOn
                          ? "animate-pop border-[#2B241E]"
                          : showHint && mirrorVal > 0
                            ? "border-dashed border-[#D96B43] bg-[#FEF6E0]"
                            : "border-dashed border-[#2B241E]/25 bg-[#FAF6EE] hover:bg-[#FFF9EB]"
                      }`}
                      style={isOn ? { backgroundColor: fill } : undefined}
                      aria-label={`对称格子 第${r + 1}行第${c + 1}列`}
                    />
                  );
                }),
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3">
          {!solved ? (
            <>
              <button
                type="button"
                onClick={() => {
                  playTapPop();
                  setShowHint((v) => !v);
                }}
                className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#2B241E] bg-[#F6D58E] px-4 py-2 text-xs font-extrabold"
              >
                <Eye className="h-4 w-4" /> {showHint ? "隐藏镜子虚影" : "看看镜子提示"}
              </button>
              <button
                type="button"
                onClick={() => {
                  playTapPop();
                  setPainted(emptyRightGrid());
                  setIsErrorTip(false);
                  setFeedback("清空啦！照着镜子左边的格子重新画吧！");
                }}
                className="inline-flex items-center gap-1 rounded-full border border-[#2B241E]/30 bg-[#FAF6EE] px-4 py-2 text-xs font-bold"
              >
                <RotateCcw className="h-4 w-4" /> 重新画
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => selectTemplate((tplIdx + 1) % TEMPLATES.length)}
              className="animate-pop rounded-full border-2 border-[#2B241E] bg-[#388660] px-7 py-2.5 text-base font-extrabold text-white"
            >
              画下一幅对称画 →
            </button>
          )}
        </div>
      </div>

      <div
        className={`flex items-center gap-2 rounded-2xl px-5 py-3 text-center text-sm font-extrabold ${
          solved
            ? "bg-[#EBF7F0] text-[#388660]"
            : isErrorTip
              ? "bg-[#FFF5EE] text-[#D96B43]"
              : "bg-[#FEF6E0] text-[#2B241E]"
        }`}
      >
        <Sparkles className="h-4 w-4 shrink-0" />
        <span>{feedback}</span>
      </div>
    </div>
  );
}
