import type { ReactElement } from "react";
import { playTapPop } from "../../speech/soundEffects";
import { buildPuzzleGridCells, type MysteryLevel } from "./hundredBoardUtils";

interface Props {
  level: MysteryLevel;
  mysteryTarget: number;
  mysteryChoices: number[];
  mysterySolved: boolean;
  onLevelChange: (lvl: MysteryLevel) => void;
  onPick: (ans: number) => void;
  onNext: () => void;
}

export function HundredMysteryPanel({
  level,
  mysteryTarget,
  mysteryChoices,
  mysterySolved,
  onLevelChange,
  onPick,
  onNext,
}: Props): ReactElement {
  const cells = buildPuzzleGridCells(mysteryTarget, level);

  const renderCell = (idx: number) => {
    const c = cells[idx];
    if (c.isTarget) {
      return (
        <div
          className={`flex h-18 w-20 flex-col items-center justify-center rounded-2xl border-2 ${
            mysterySolved
              ? "animate-pop border-[#388660] bg-[#EBF7F0] text-[#388660]"
              : "border-dashed border-[#D96B43] bg-[#FFF5EE] text-[#D96B43]"
          }`}
        >
          <span className="text-3xl font-extrabold">{mysterySolved ? c.value : "?"}</span>
        </div>
      );
    }
    if (c.hidden && !mysterySolved) {
      return (
        <div className="flex h-18 w-20 flex-col items-center justify-center rounded-2xl border border-dashed border-[#2B241E]/20 bg-[#FAF6EE]/50 text-[#68594B]/40">
          <span className="text-xs font-bold">{c.label || "空"}</span>
        </div>
      );
    }
    return (
      <div className={`flex h-18 w-20 flex-col items-center justify-center rounded-2xl border-2 border-[#2B241E]/25 ${idx === 0 || idx === 4 ? "bg-[#EBF3FA]" : "bg-[#FAF6EE]"}`}>
        <span className={`text-[10px] font-bold ${idx === 0 || idx === 4 ? "text-[#2F72B0]" : "text-[#68594B]"}`}>{c.label}</span>
        <span className="text-2xl font-extrabold text-[#2B241E]">{c.value}</span>
      </div>
    );
  };

  return (
    <div className="flex w-full flex-col items-center gap-5 rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-center gap-2">
        {([
          [1, "L1 四邻十字"],
          [2, "L2 仅上下 ±10"],
          [3, "L3 三格残缺 L 拼图"],
        ] as const).map(([lvl, label]) => (
          <button
            key={lvl}
            type="button"
            onClick={() => { playTapPop(); onLevelChange(lvl); }}
            className={`rounded-full border px-3 py-1 text-xs font-extrabold ${
              level === lvl ? "border-[#2B241E] bg-[#DCEAF7] text-[#204E7A]" : "border-[#2B241E]/25 bg-[#FAF6EE] text-[#68594B]"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-3 gap-2.5">
        <div />
        {renderCell(0)}
        <div />
        {renderCell(1)}
        {renderCell(2)}
        {renderCell(3)}
        <div />
        {renderCell(4)}
        <div />
      </div>

      <div className="flex flex-wrap justify-center gap-3">
        {mysteryChoices.map((n) => (
          <button
            key={n}
            type="button"
            disabled={mysterySolved}
            onClick={() => onPick(n)}
            className={`h-14 w-18 rounded-2xl border-2 border-[#2B241E] text-2xl font-extrabold transition active:scale-95 ${
              mysterySolved && n === mysteryTarget ? "scale-105 bg-[#388660] text-white" : "bg-[#FFFDF8] hover:bg-[#F6D58E]"
            }`}
          >
            {n}
          </button>
        ))}
      </div>

      {mysterySolved && (
        <button type="button" onClick={() => { playTapPop(); onNext(); }} className="animate-pop rounded-full border-2 border-[#2B241E] bg-[#D96B43] px-7 py-2.5 text-base font-extrabold text-white">
          再猜下一个神秘数 →
        </button>
      )}
    </div>
  );
}
