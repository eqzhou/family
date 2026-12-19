import { CheckCircle2, Minus, Plus } from "lucide-react";
import { type ReactElement, useState } from "react";
import { apiClient } from "../../services/apiClient";
import { speakText } from "../../speech/speechBridge";
import { playGentleNudge, playMarimbaStep, playSuccessChime } from "../../speech/soundEffects";
import { TokenIllustration } from "../SvgIcons";

interface Props {
  childId: string;
  whole: number;
  iconKey: string;
  onStarEarned: () => void;
  onFeedback: (msg: string) => void;
}

export function PlateSplitTriplePanel({
  childId,
  whole,
  iconKey,
  onStarEarned,
  onFeedback,
}: Props): ReactElement {
  const safeWhole = Math.max(6, Math.min(18, whole));
  const [counts, setCounts] = useState<[number, number, number]>([2, 2, safeWhole - 4]);
  const [saved, setSaved] = useState<string[]>([]);

  const sum = counts[0] + counts[1] + counts[2];
  const valid = sum === safeWhole && counts.every((v) => v >= 1);

  const adjust = (idx: 0 | 1 | 2, delta: 1 | -1) => {
    const next = [...counts] as [number, number, number];
    const target = Math.max(0, Math.min(safeWhole, next[idx] + delta));
    next[idx] = target;
    setCounts(next);
    playMarimbaStep(target);
  };

  const handleSave = () => {
    if (!valid) {
      playGentleNudge();
      const msg =
        sum !== safeWhole
          ? `现在三盘加起来是 ${sum} 个，要正好凑成 ${safeWhole} 个哦！`
          : "三个盘子里每个盘子都至少放 1 个果子哦！";
      onFeedback(msg);
      void speakText(msg, "zh-CN");
      return;
    }
    const sig = `${counts[0]}+${counts[1]}+${counts[2]}`;
    if (saved.includes(sig)) {
      playGentleNudge();
      onFeedback(`${sig} 已经记下来啦，换一种摆法试试吧！`);
      return;
    }
    playSuccessChime();
    setSaved((prev) => [...prev, sig]);
    const msg = `太会动脑啦！三盘拆分：${counts[0]} + ${counts[1]} + ${counts[2]} = ${safeWhole}！`;
    onFeedback(msg);
    onStarEarned();
    void speakText(msg, "zh-CN");
    apiClient.recordMathLabPracticeSafe(childId, {
      skillId: "plate_split",
      correct: true,
      attemptNumber: 1,
      detailNote: `triple_${sig}=${safeWhole}`,
    });
  };

  const labels = ["左盘", "中盘", "右盘"] as const;
  const styles = [
    "border-[#D96B43]/50 bg-[#FFF9F2]",
    "border-[#D89216]/50 bg-[#FEF9EC]",
    "border-[#2F72B0]/50 bg-[#F4F9FE]",
  ];

  return (
    <div className="flex w-full flex-col items-center gap-4 rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] p-4 sm:p-6">
      <span className="rounded-2xl bg-[#F3EAD8] px-5 py-1.5 text-xl font-extrabold text-[#2B241E] sm:text-2xl">
        {counts[0]} + {counts[1]} + {counts[2]} ={" "}
        <span className={sum === safeWhole ? "text-[#388660]" : "text-[#D96B43]"}>{sum}</span>
        {" "}（目标 {safeWhole}）
      </span>

      <div className="grid w-full grid-cols-3 gap-2 sm:gap-3">
        {([0, 1, 2] as const).map((idx) => (
          <div
            key={idx}
            className={`flex min-h-[160px] flex-col items-center justify-between rounded-2xl border-2 border-dashed p-2.5 ${styles[idx]}`}
          >
            <span className="text-xs font-extrabold text-[#2B241E]">
              {labels[idx]}：{counts[idx]}
            </span>
            <div className="my-2 flex flex-wrap items-center justify-center gap-1">
              {Array.from({ length: counts[idx] }, (_, i) => (
                <TokenIllustration key={i} iconKey={iconKey} size={counts[idx] > 6 ? 24 : 30} />
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label={`${labels[idx]}减1`}
                onClick={() => adjust(idx, -1)}
                className="grid size-8 place-items-center rounded-full border border-[#2B241E]/30 bg-white"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-label={`${labels[idx]}加1`}
                onClick={() => adjust(idx, 1)}
                className="grid size-8 place-items-center rounded-full border border-[#2B241E]/30 bg-white"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>

      <button
        type="button"
        onClick={handleSave}
        className="inline-flex items-center gap-2 rounded-full border-2 border-[#2B241E] bg-[#388660] px-7 py-2.5 text-base font-extrabold text-white active:scale-95"
      >
        <CheckCircle2 className="h-5 w-5" /> 记录三盘分法（{counts.join(" + ")}）
      </button>

      {saved.length > 0 && (
        <div className="flex w-full flex-wrap gap-2 rounded-2xl bg-[#FAF6EE] p-3">
          {saved.map((sig) => (
            <span key={sig} className="rounded-xl border border-[#388660] bg-[#EBF7F0] px-3 py-1 text-xs font-extrabold text-[#225C3E]">
              {sig} = {safeWhole}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
