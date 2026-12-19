import type { ReactElement } from "react";
import { TokenIllustration } from "../SvgIcons";

export function renderTenFrameBoxes(
  frameCells: number,
  primary: number,
  secondary: number,
  crossOut: number,
  iconKey: string,
  secondaryIconKey: string,
): ReactElement {
  const frames = frameCells > 10 ? [10, 10] : [frameCells === 5 ? 5 : 10];
  let globalIdx = 0;
  return (
    <div className="flex flex-wrap items-center gap-3">
      {frames.map((cellCount, fIdx) => (
        <div key={`frame-${fIdx}`} className="grid grid-cols-5 border-2 border-[#2B241E] bg-white">
          {Array.from({ length: cellCount }, (_, cIdx) => {
            const idx = globalIdx++;
            const isPrimary = idx < primary;
            const isSecondary = !isPrimary && idx < primary + secondary;
            const crossed = crossOut > 0 && idx < crossOut;
            return (
              <div
                key={`cell-${cIdx}`}
                className="relative flex h-9 w-9 items-center justify-center border border-[#2B241E]/40"
              >
                {isPrimary && <TokenIllustration iconKey={iconKey} size={24} />}
                {isSecondary && (
                  <TokenIllustration iconKey={secondaryIconKey || "star"} size={22} tintHex="#2F72B0" />
                )}
                {crossed && (
                  <svg viewBox="0 0 36 36" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
                    <line x1="5" y1="5" x2="31" y2="31" stroke="#B91C1C" strokeWidth="2.8" strokeLinecap="round" />
                  </svg>
                )}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

export function renderNumberBondSvg(whole: number, partA: number): ReactElement {
  return (
    <svg viewBox="0 0 220 120" className="mx-auto h-28 w-52" role="img" aria-label="数字分合树">
      <line x1="110" y1="42" x2="55" y2="82" stroke="#2B241E" strokeWidth="2.5" />
      <line x1="110" y1="42" x2="165" y2="82" stroke="#2B241E" strokeWidth="2.5" />
      <circle cx="110" cy="28" r="22" fill="#FEF6E0" stroke="#2B241E" strokeWidth="2.5" />
      <text x="110" y="34" textAnchor="middle" fontSize="18" fontWeight="800" fill="#111111">{whole}</text>
      <circle cx="55" cy="92" r="20" fill="#FFFFFF" stroke="#2B241E" strokeWidth="2.5" />
      <text x="55" y="98" textAnchor="middle" fontSize="16" fontWeight="800" fill="#111111">{partA}</text>
      <circle cx="165" cy="92" r="20" fill="#FFFFFF" stroke="#2B241E" strokeWidth="2.5" strokeDasharray="4 3" />
      <text x="165" y="98" textAnchor="middle" fontSize="16" fontWeight="800" fill="#68594B">?</text>
    </svg>
  );
}

export function renderNumberLineSvg(
  lineMax: number,
  startTick: number,
  delta: number,
  direction: string,
  questionKind: string,
  targetTick: number,
  delta2: number,
): ReactElement {
  const safeMax = Math.max(10, lineMax);
  const stepX = 276 / safeMax;
  const startX = 16 + startTick * stepX;
  const isRight = direction !== "left";
  const isMissingDelta = questionKind === "missing_delta";
  const firstEndTick = Math.max(0, Math.min(safeMax, isMissingDelta ? targetTick : startTick + (isRight ? delta : -delta)));
  const endX = 16 + firstEndTick * stepX;
  const midX = (startX + endX) / 2;
  const secondEndTick = Math.max(0, Math.min(safeMax, firstEndTick + delta2));
  const end2X = 16 + secondEndTick * stepX;
  const mid2X = (endX + end2X) / 2;
  return (
    <div className="flex flex-col gap-1">
      <svg viewBox="0 0 308 78" className="w-full max-w-sm" role="img" aria-label="数轴跳步">
        <line x1="12" y1="48" x2="296" y2="48" stroke="#2B241E" strokeWidth="2.5" />
        <path d="M291 43 L298 48 L291 53" fill="none" stroke="#2B241E" strokeWidth="2.2" />
        {Array.from({ length: safeMax + 1 }, (_, tick) => {
          const x = 16 + tick * stepX;
          const major = tick === 0 || tick === 5 || tick === 10 || tick === 15 || tick === 20;
          return (
            <g key={`tk-${tick}`}>
              <line x1={x} y1={major ? 39 : 42} x2={x} y2={major ? 56 : 54} stroke="#2B241E" strokeWidth={major ? 2.2 : 1.5} />
              {(safeMax <= 10 || tick % 2 === 0 || tick === startTick || (isMissingDelta && tick === targetTick)) && (
                <text x={x} y="70" textAnchor="middle" fontSize={safeMax > 12 ? 9 : 11} fontWeight="700" fill="#111111">{tick}</text>
              )}
            </g>
          );
        })}
        <circle cx={startX} cy="36" r="6" fill="#388660" stroke="#2B241E" strokeWidth="2" />
        {isMissingDelta && <circle cx={endX} cy="36" r="6" fill="#FEF6E0" stroke="#D96B43" strokeWidth="2" />}
        <path d={`M${startX} 28 Q${midX} 6 ${endX} 28`} fill="none" stroke="#D96B43" strokeWidth="2.2" strokeDasharray="4 3" />
        <text x={midX} y="14" textAnchor="middle" fontSize="10" fontWeight="800" fill="#B74D29">
          {isMissingDelta ? "?" : isRight ? `+${delta}` : `-${delta}`}
        </text>
        {!isMissingDelta && delta2 !== 0 && (
          <>
            <path d={`M${endX} 28 Q${mid2X} 10 ${end2X} 28`} fill="none" stroke="#2F72B0" strokeWidth="2" strokeDasharray="3 2" />
            <text x={mid2X} y="18" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#2F72B0">
              {delta2 > 0 ? `+${delta2}` : `${delta2}`}
            </text>
          </>
        )}
      </svg>
    </div>
  );
}

export function renderBalanceSvg(
  leftTotal: number,
  rightKnown: number,
  substituteRatio: number,
  substituteLeftCount: number,
  iconKey: string,
  secondaryIconKey: string,
): ReactElement {
  if (substituteRatio > 0 && substituteLeftCount > 0) {
    return (
      <div className="flex flex-col gap-1.5 rounded-lg border border-[#2B241E]/35 bg-[#FAF6EE]/60 p-2 text-xs font-extrabold text-[#2B241E]">
        <div className="flex items-center justify-center gap-1.5">
          <TokenIllustration iconKey={iconKey} size={22} />
          <span>=</span>
          {Array.from({ length: Math.min(substituteRatio, 6) }, (_, i) => (
            <TokenIllustration key={`sr-${i}`} iconKey={secondaryIconKey} size={18} />
          ))}
          {substituteRatio > 6 && <span>×{substituteRatio}</span>}
        </div>
        <div className="flex items-center justify-center gap-1.5 border-t border-dashed border-[#2B241E]/30 pt-1.5">
          {Array.from({ length: Math.min(substituteLeftCount, 6) }, (_, i) => (
            <TokenIllustration key={`sl-${i}`} iconKey={iconKey} size={22} />
          ))}
          {substituteLeftCount > 6 && <span>×{substituteLeftCount}</span>}
          <span>=</span>
          <span className="rounded border-2 border-dashed border-[#2B241E] bg-white px-2.5 py-0.5 text-[#68594B]">?</span>
        </div>
      </div>
    );
  }
  return (
    <svg viewBox="0 0 260 112" className="mx-auto h-28 w-64" role="img" aria-label="等臂天平">
      <polygon points="130,42 118,98 142,98" fill="#FAF6EE" stroke="#2B241E" strokeWidth="2.4" />
      <rect x="92" y="96" width="76" height="8" rx="4" fill="#2B241E" />
      <line x1="36" y1="42" x2="224" y2="42" stroke="#2B241E" strokeWidth="3.5" strokeLinecap="round" />
      <rect x="24" y="16" width="54" height="24" rx="6" fill="#FEF6E0" stroke="#2B241E" strokeWidth="2.2" />
      <text x="51" y="33" textAnchor="middle" fontSize="15" fontWeight="800" fill="#111111">{leftTotal}</text>
      <rect x="148" y="16" width="38" height="24" rx="6" fill="#FFFFFF" stroke="#2B241E" strokeWidth="2.2" />
      <text x="167" y="33" textAnchor="middle" fontSize="14" fontWeight="800" fill="#111111">{rightKnown}</text>
      <rect x="192" y="16" width="38" height="24" rx="6" fill="#FFFFFF" stroke="#2B241E" strokeWidth="2.2" strokeDasharray="4 3" />
      <text x="211" y="33" textAnchor="middle" fontSize="14" fontWeight="800" fill="#68594B">?</text>
    </svg>
  );
}
