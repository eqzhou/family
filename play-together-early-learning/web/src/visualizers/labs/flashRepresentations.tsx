import type { ReactElement } from "react";
import { TokenIllustration } from "../SvgIcons";

const DICE_POSITIONS: Record<number, number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

function seededRandom(seedText: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seedText.length; i += 1) {
    h ^= seedText.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return () => {
    h += 0x6d2b79f5;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildJitteredScatterSlots(total: number, seedKey: string): Array<[number, number]> {
  const rng = seededRandom(seedKey);
  const cols = total <= 6 ? 3 : 4;
  const rows = Math.ceil(total / cols);
  const slots: Array<[number, number]> = [];
  for (let idx = 0; idx < total; idx += 1) {
    const r = Math.floor(idx / cols);
    const c = idx % cols;
    const baseX = ((c + 0.5) / cols) * 80 + 10;
    const baseY = ((r + 0.5) / rows) * 76 + 12;
    const jx = (rng() - 0.5) * 9;
    const jy = (rng() - 0.5) * 8;
    slots.push([Math.max(10, Math.min(90, baseX + jx)), Math.max(14, Math.min(88, baseY + jy))]);
  }
  return slots;
}

function HandSvg({ raisedCount, flip }: { raisedCount: number; flip?: boolean }): ReactElement {
  const fingerX = [22, 36, 50, 64, 78];
  const fingerTop = [46, 18, 12, 18, 30];
  return (
    <svg
      viewBox="0 0 100 110"
      className={`h-28 w-24 sm:h-32 sm:w-28 ${flip ? "-scale-x-100" : ""}`}
      aria-label={`手势 ${raisedCount} 根手指`}
    >
      <rect x="26" y="56" width="52" height="40" rx="18" fill="#FDE6C4" stroke="#2B241E" strokeWidth="3.5" />
      {fingerX.map((x, idx) => {
        const up = idx < raisedCount;
        return up ? (
          <line
            key={idx}
            x1={x}
            y1={idx === 0 ? 70 : 62}
            x2={idx === 0 ? 12 : x}
            y2={fingerTop[idx]}
            stroke="#2B241E"
            strokeWidth="12"
            strokeLinecap="round"
          />
        ) : (
          <circle key={idx} cx={x} cy={62} r={5} fill="#E9C699" stroke="#2B241E" strokeWidth="2.5" />
        );
      })}
      {fingerX.map((x, idx) =>
        idx < raisedCount ? (
          <line
            key={`f-${idx}`}
            x1={x}
            y1={idx === 0 ? 70 : 62}
            x2={idx === 0 ? 12 : x}
            y2={fingerTop[idx]}
            stroke="#FDE6C4"
            strokeWidth="6"
            strokeLinecap="round"
          />
        ) : null,
      )}
    </svg>
  );
}

interface RepProps {
  layout: string;
  problemId: string;
  total: number;
  groupA: number;
  groupB: number;
  iconKey: string;
  solved: boolean;
}

export function FlashRepresentation({
  layout,
  problemId,
  total,
  groupA,
  groupB,
  iconKey,
  solved,
}: RepProps): ReactElement {
  if (layout === "dice" && total <= 6) {
    return (
      <div className="grid h-44 w-44 grid-cols-3 grid-rows-3 place-items-center rounded-3xl border-2 border-[#2B241E]/25 bg-[#FAF6EE] p-3">
        {Array.from({ length: 9 }, (_, i) => (
          <div key={i} className="flex items-center justify-center">
            {(DICE_POSITIONS[total] ?? []).includes(i) && (
              <TokenIllustration iconKey={iconKey} size={42} />
            )}
          </div>
        ))}
      </div>
    );
  }

  if (layout === "fingers" && total <= 10) {
    const leftHand = Math.min(5, total);
    const rightHand = Math.max(0, total - 5);
    return (
      <div className="flex flex-col items-center gap-2">
        <div className="flex items-end justify-center gap-3 rounded-2xl bg-[#FAF6EE] px-4 py-2">
          <div className={`rounded-2xl border-2 p-1 transition ${solved ? "border-[#388660] bg-[#EBF7F0]" : "border-transparent"}`}>
            <HandSvg raisedCount={leftHand} />
          </div>
          {rightHand > 0 && (
            <div className={`rounded-2xl border-2 p-1 transition ${solved ? "border-[#2F72B0] bg-[#EBF3FA]" : "border-transparent"}`}>
              <HandSvg raisedCount={rightHand} flip />
            </div>
          )}
        </div>
        {solved && (
          <span className="text-xs font-extrabold text-[#225C3E]">
            {rightHand > 0 ? `${leftHand} + ${rightHand} = ${total}` : `一共 ${total} 根手指`}
          </span>
        )}
      </div>
    );
  }

  if (layout === "rekenrek") {
    const rowTop = Math.min(10, total);
    const rowBot = Math.max(0, total - 10);
    const renderRow = (count: number, rowLabel: string, tint: string) => (
      <div className="relative flex w-full items-center gap-1 rounded-full border-2 border-[#2B241E]/25 bg-[#FAF6EE] px-3 py-2">
        <div className="pointer-events-none absolute inset-x-3 top-1/2 h-1 -translate-y-1/2 bg-[#2B241E]/25" />
        {Array.from({ length: 10 }, (_, idx) => {
          const active = idx < count;
          const isFivePlus = idx >= 5;
          return (
            <span
              key={idx}
              aria-hidden="true"
              className={`relative z-10 h-6 w-6 rounded-full border-2 transition sm:h-7 sm:w-7 ${
                active
                  ? solved && rowBot === 0
                    ? isFivePlus
                      ? "scale-105 border-[#2F72B0] bg-[#5DA0D6]"
                      : "scale-105 border-[#D96B43] bg-[#F29D52]"
                    : `border-[#2B241E] ${isFivePlus ? "bg-[#F6D58E]" : tint}`
                  : "border-[#2B241E]/15 bg-white/40 opacity-25"
              }`}
            />
          );
        })}
        {solved && <span className="ml-1 shrink-0 text-[10px] font-extrabold text-[#68594B]">{rowLabel}</span>}
      </div>
    );
    return (
      <div className="flex w-full max-w-sm flex-col gap-3">
        {renderRow(rowTop, `${rowTop}`, "bg-[#D96B43]")}
        {total > 10 && renderRow(rowBot, `${rowBot}`, "bg-[#388660]")}
      </div>
    );
  }

  if (layout === "ten_frame") {
    const frames = total > 10 ? [Math.min(10, total), total - 10] : [total];
    return (
      <div className="flex flex-wrap items-center justify-center gap-3">
        {frames.map((filled, fIdx) => (
          <div
            key={fIdx}
            className={`grid grid-cols-5 gap-1.5 rounded-2xl border-2 p-2.5 transition ${
              solved
                ? fIdx === 0
                  ? "border-[#388660] bg-[#EBF7F0] ring-2 ring-[#388660]/25"
                  : "border-[#2F72B0] bg-[#EBF3FA] ring-2 ring-[#2F72B0]/25"
                : "border-[#2B241E]/25 bg-[#FAF6EE]"
            }`}
          >
            {Array.from({ length: 10 }, (_, idx) => (
              <div
                key={idx}
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-dashed border-[#2B241E]/20 bg-white sm:h-10 sm:w-10"
              >
                {idx < filled && (
                  <TokenIllustration
                    iconKey={fIdx === 0 && idx < 5 ? iconKey : fIdx === 0 ? iconKey : "star_blue"}
                    size={28}
                  />
                )}
              </div>
            ))}
          </div>
        ))}
      </div>
    );
  }

  if (layout === "scattered") {
    const slots = buildJitteredScatterSlots(total, problemId);
    return (
      <div className="relative h-56 w-full max-w-sm rounded-2xl bg-[#FAF6EE]/80">
        {slots.map(([x, y], idx) => (
          <div
            key={idx}
            className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full p-0.5 transition ${
              solved
                ? idx < groupA
                  ? "ring-2 ring-[#388660] bg-[#EBF7F0]"
                  : "ring-2 ring-[#2F72B0] bg-[#EBF3FA]"
                : ""
            }`}
            style={{ left: `${x}%`, top: `${y}%` }}
          >
            <TokenIllustration iconKey={idx < groupA ? iconKey : "star_blue"} size={38} />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="grid w-full max-w-sm grid-cols-2 items-center gap-2 sm:gap-5">
      <div
        className={`flex flex-wrap items-center justify-center gap-1 rounded-2xl border-2 p-1.5 transition-all [container-type:inline-size] [&>img]:max-h-[24cqw] [&>img]:max-w-[24cqw] ${
          solved
            ? "scale-103 border-[#388660] bg-[#EBF7F0] ring-2 ring-[#388660]/30"
            : "border-dashed border-[#D96B43]/35 bg-[#FFF9EB]"
        }`}
      >
        {Array.from({ length: groupA }, (_, idx) => (
          <TokenIllustration key={`a-${idx}`} iconKey={iconKey} size={total > 10 ? 30 : 42} />
        ))}
        {solved && (
          <span className="w-full text-center text-xs font-extrabold text-[#388660]">
            左组 {groupA} 个
          </span>
        )}
      </div>
      {groupB > 0 && (
        <div
          className={`flex flex-wrap items-center justify-center gap-1 rounded-2xl border-2 p-1.5 transition-all [container-type:inline-size] [&>img]:max-h-[24cqw] [&>img]:max-w-[24cqw] ${
            solved
              ? "scale-103 border-[#2F72B0] bg-[#EBF3FA] ring-2 ring-[#2F72B0]/30"
              : "border-dashed border-[#2F72B0]/35 bg-[#F4F9FE]"
          }`}
        >
          {Array.from({ length: groupB }, (_, idx) => (
            <TokenIllustration key={`b-${idx}`} iconKey="star_blue" size={total > 10 ? 30 : 42} />
          ))}
          {solved && (
            <span className="w-full text-center text-xs font-extrabold text-[#2F72B0]">
              右组 {groupB} 个
            </span>
          )}
        </div>
      )}
    </div>
  );
}
