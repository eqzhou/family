import { type MutableRefObject, type ReactElement } from "react";
import { TokenIllustration } from "../SvgIcons";

interface Props {
  hopMax: number;
  startTick: number;
  frogPos: number;
  hopAnimKey: number;
  solved: boolean;
  tickRefs: MutableRefObject<Record<number, HTMLButtonElement | null>>;
  onSelectTick: (tick: number) => void;
}

export function NumberLineTrack({
  hopMax,
  startTick,
  frogPos,
  hopAnimKey,
  solved,
  tickRefs,
  onSelectTick,
}: Props): ReactElement {
  const netSteps = frogPos - startTick;
  const hopTicks = Array.from({ length: hopMax + 1 }, (_, i) => i);
  const startPct = (startTick / hopMax) * 100;
  const curPct = (frogPos / hopMax) * 100;

  return (
    <div className="w-full overflow-x-auto pb-2 pt-14">
      <div
        className={`relative mx-auto px-4 ${
          hopMax > 10 ? "min-w-[600px] max-w-2xl" : "w-full max-w-xl"
        }`}
      >
        {netSteps !== 0 && (
          <svg
            viewBox="0 0 100 24"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-x-4 -top-8 h-9 w-[calc(100%-32px)] overflow-visible"
          >
            <path
              d={`M ${startPct} 22 Q ${(startPct + curPct) / 2} 2 ${curPct} 22`}
              fill="none"
              stroke={netSteps > 0 ? "#388660" : "#2F72B0"}
              strokeWidth="1.6"
              strokeDasharray="2.5 1.8"
            />
          </svg>
        )}

        <div
          className="pointer-events-none absolute -top-12 -translate-x-1/2 transition-[left] duration-200"
          style={{ left: `calc(16px + (100% - 32px) * ${frogPos / hopMax})` }}
        >
          <div key={`frog-${hopAnimKey}`} className="animate-frog-hop">
            <TokenIllustration iconKey="frog" size={46} />
          </div>
        </div>

        <div className="h-2 w-full rounded-full bg-[#2B241E]/20" />

        <div className="relative -mt-3 flex items-start justify-between">
          {hopTicks.map((tick) => {
            const isLandmark = tick === 0 || tick % 5 === 0;
            const isStart = tick === startTick;
            const isCur = tick === frogPos;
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
                    isCur ? "text-[#388660]" : isLandmark ? "text-[#2B241E]" : "text-[#68594B]"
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
