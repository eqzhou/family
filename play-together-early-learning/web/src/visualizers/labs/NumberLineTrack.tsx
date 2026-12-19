import { type MutableRefObject, type ReactElement } from "react";
import { TokenIllustration } from "../SvgIcons";

export interface HopSegment {
  from: number;
  to: number;
}

interface Props {
  hopMax: number;
  startTick: number;
  frogPos: number;
  hopAnimKey: number;
  solved: boolean;
  segments?: readonly HopSegment[];
  targetHintTick?: number | null;
  tickRefs: MutableRefObject<Record<number, HTMLButtonElement | null>>;
  onSelectTick: (tick: number) => void;
}

export function NumberLineTrack({
  hopMax,
  startTick,
  frogPos,
  hopAnimKey,
  solved,
  segments = [],
  targetHintTick = null,
  tickRefs,
  onSelectTick,
}: Props): ReactElement {
  const netSteps = frogPos - startTick;
  const hopTicks = Array.from({ length: hopMax + 1 }, (_, i) => i);
  const activeSegments: HopSegment[] =
    segments.length > 0 ? [...segments] : netSteps !== 0 ? [{ from: startTick, to: frogPos }] : [];

  return (
    <div className="w-full overflow-x-auto pb-2 pt-16">
      <div
        className={`relative mx-auto px-4 ${
          hopMax > 10 ? "min-w-[640px] max-w-2xl" : "w-full max-w-xl"
        }`}
      >
        {activeSegments.length > 0 && (
          <svg
            viewBox="0 0 100 28"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-x-4 -top-10 h-11 w-[calc(100%-32px)] overflow-visible"
          >
            {activeSegments.map((seg, idx) => {
              const x1 = (seg.from / hopMax) * 100;
              const x2 = (seg.to / hopMax) * 100;
              const forward = seg.to >= seg.from;
              const span = Math.abs(x2 - x1);
              const apexY = Math.max(2, 24 - Math.min(20, span * 0.45 + 6));
              const midX = (x1 + x2) / 2;
              return (
                <g key={`${idx}-${seg.from}-${seg.to}`}>
                  <path
                    d={`M ${x1} 26 Q ${midX} ${apexY} ${x2} 26`}
                    fill="none"
                    stroke={forward ? "#388660" : "#2F72B0"}
                    strokeWidth="1.5"
                    strokeDasharray="2.4 1.6"
                  />
                  {span >= 5 && (
                    <text
                      x={midX}
                      y={Math.max(5, apexY + 2)}
                      textAnchor="middle"
                      fontSize="3.4"
                      fontWeight="800"
                      fill={forward ? "#225C3E" : "#204E7A"}
                    >
                      {forward ? `+${seg.to - seg.from}` : `${seg.to - seg.from}`}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        )}

        <div
          className="pointer-events-none absolute -top-12 -translate-x-1/2 transition-[left] duration-200"
          style={{ left: `calc(16px + (100% - 32px) * ${frogPos / hopMax})` }}
        >
          <div key={`frog-${hopAnimKey}`} className="animate-frog-hop">
            <TokenIllustration iconKey="frog" size={44} />
          </div>
        </div>

        <div className="h-2 w-full rounded-full bg-[#2B241E]/20" />

        <div className="relative -mt-3 flex items-start justify-between">
          {hopTicks.map((tick) => {
            const isLandmark = tick === 0 || tick % 5 === 0;
            const isStart = tick === startTick;
            const isCur = tick === frogPos;
            const isTargetHint = targetHintTick === tick;
            const inSpan =
              (tick >= startTick && tick <= frogPos) || (tick <= startTick && tick >= frogPos);
            return (
              <button
                key={tick}
                ref={(el) => {
                  tickRefs.current[tick] = el;
                }}
                type="button"
                disabled={solved}
                onClick={() => onSelectTick(tick)}
                className="flex flex-col items-center gap-1 focus:outline-none"
              >
                <span
                  className={`h-4 w-4 rounded-full border-2 transition ${
                    isCur
                      ? "scale-125 border-[#2B241E] bg-[#388660]"
                      : isTargetHint
                        ? "scale-110 border-[#D96B43] bg-[#FEF6E0] ring-2 ring-[#D96B43]/35"
                        : isStart
                          ? "border-[#2B241E] bg-[#F6D58E]"
                          : inSpan
                            ? "border-[#388660] bg-[#EBF7F0]"
                            : isLandmark
                              ? "border-[#2B241E] bg-[#FFFDF8]"
                              : "border-[#2B241E]/40 bg-white"
                  }`}
                />
                <span
                  className={`text-xs font-extrabold ${
                    isCur
                      ? "text-[#388660]"
                      : isTargetHint
                        ? "text-[#D96B43]"
                        : isLandmark
                          ? "text-[#2B241E]"
                          : "text-[#68594B]"
                  }`}
                >
                  {tick}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
