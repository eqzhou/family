import type { ReactElement } from "react";

interface Props {
  hour: number;
  minute: 0 | 30;
  highlightHour?: boolean;
  onPickHour?: (h: number) => void;
}

export function ClockFaceSvg({
  hour,
  minute,
  highlightHour = true,
  onPickHour,
}: Props): ReactElement {
  const hourAngle = ((hour % 12) + minute / 60) * 30;
  const minuteAngle = minute * 6;

  return (
    <svg viewBox="0 0 240 240" className="h-56 w-56 select-none sm:h-64 sm:w-64">
      <circle cx="120" cy="120" r="110" fill="#FFFDF8" stroke="#2B241E" strokeWidth="6" />
      <circle cx="120" cy="120" r="100" fill="none" stroke="#F6D58E" strokeWidth="4" />

      {Array.from({ length: 12 }, (_, i) => {
        const num = i + 1;
        const rad = ((num * 30 - 90) * Math.PI) / 180;
        const nx = 120 + Math.cos(rad) * 76;
        const ny = 120 + Math.sin(rad) * 76;
        const tx = 120 + Math.cos(rad) * 95;
        const ty = 120 + Math.sin(rad) * 95;
        const isTwelveOrSix = num === 12 || num === 6;
        return (
          <g
            key={num}
            onClick={() => onPickHour?.(num)}
            className={onPickHour ? "cursor-pointer" : undefined}
          >
            <circle
              cx={tx}
              cy={ty}
              r={isTwelveOrSix ? 4 : 2.5}
              fill={isTwelveOrSix ? "#D96B43" : "#68594B"}
            />
            <circle
              cx={nx}
              cy={ny}
              r="15"
              fill={highlightHour && hour === num ? "#FEF6E0" : "transparent"}
            />
            <text
              x={nx}
              y={ny + 6}
              textAnchor="middle"
              fontSize="18"
              fontWeight="800"
              fill={highlightHour && hour === num ? "#D96B43" : "#2B241E"}
            >
              {num}
            </text>
          </g>
        );
      })}

      {/* Minute hand (long sky-blue) */}
      <g transform={`rotate(${minuteAngle} 120 120)`} className="pointer-events-none">
        <line
          x1="120"
          y1="120"
          x2="120"
          y2="46"
          stroke="#2F72B0"
          strokeWidth="6"
          strokeLinecap="round"
        />
      </g>

      {/* Hour hand (short coral-red) */}
      <g transform={`rotate(${hourAngle} 120 120)`} className="pointer-events-none">
        <line
          x1="120"
          y1="120"
          x2="120"
          y2="68"
          stroke="#D96B43"
          strokeWidth="9"
          strokeLinecap="round"
        />
      </g>

      <circle cx="120" cy="120" r="8" fill="#2B241E" />
      <circle cx="120" cy="120" r="3.5" fill="#F6D58E" />
    </svg>
  );
}
