import { type PointerEvent, type ReactElement, useRef } from "react";
import {
  type ClockLevel,
  type ClockMinute,
  pointerToClockAngle,
  snapAngleToHour,
  snapAngleToMinute,
} from "./clockDialUtils";

interface Props {
  hour: number;
  minute: number;
  highlightHour?: boolean;
  showHands?: boolean;
  isNight?: boolean;
  dragLevel?: ClockLevel;
  className?: string;
  onPickHour?: (h: number) => void;
  onDragTime?: (hour: number, minute: ClockMinute) => void;
}

export function ClockFaceSvg({
  hour,
  minute,
  highlightHour = true,
  showHands = true,
  isNight = false,
  dragLevel = 2,
  className,
  onPickHour,
  onDragTime,
}: Props): ReactElement {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const draggingRef = useRef<"minute" | "hour" | null>(null);
  const hourAngle = ((hour % 12) + minute / 60) * 30;
  const minuteAngle = minute * 6;

  const updateFromPointer = (e: PointerEvent<SVGSVGElement>) => {
    if (!onDragTime || !svgRef.current || !draggingRef.current) return;
    const angle = pointerToClockAngle(e.clientX, e.clientY, svgRef.current.getBoundingClientRect());
    if (draggingRef.current === "minute") {
      const nextMin = snapAngleToMinute(angle, dragLevel);
      const prevMin = minute;
      let nextHour = hour;
      if (prevMin === 45 && nextMin === 0) nextHour = hour === 12 ? 1 : hour + 1;
      else if (prevMin === 0 && nextMin === 45) nextHour = hour === 1 ? 12 : hour - 1;
      onDragTime(nextHour, nextMin);
    } else {
      onDragTime(snapAngleToHour(angle), minute as ClockMinute);
    }
  };

  return (
    <svg
      ref={svgRef}
      viewBox="0 0 240 240"
      onPointerMove={updateFromPointer}
      onPointerUp={() => {
        draggingRef.current = null;
      }}
      onPointerCancel={() => {
        draggingRef.current = null;
      }}
      className={className ?? "h-56 w-56 touch-none select-none sm:h-64 sm:w-64"}
    >
      <circle
        cx="120"
        cy="120"
        r="112"
        fill={isNight ? "#1E2A4A" : "#FFF6DC"}
        stroke="#2B241E"
        strokeWidth="6"
      />
      <circle cx="120" cy="120" r="102" fill={isNight ? "#27375F" : "#FFFDF8"} stroke={isNight ? "#F6D58E" : "#F6D58E"} strokeWidth="4" />

      {/* Day sun / Night moon accent */}
      <text x="120" y="64" textAnchor="middle" fontSize="14" aria-hidden="true">
        {isNight ? "🌙" : "☀️"}
      </text>

      {Array.from({ length: 12 }, (_, i) => {
        const num = i + 1;
        const rad = ((num * 30 - 90) * Math.PI) / 180;
        const nx = 120 + Math.cos(rad) * 76;
        const ny = 120 + Math.sin(rad) * 76;
        const tx = 120 + Math.cos(rad) * 95;
        const ty = 120 + Math.sin(rad) * 95;
        const isQuarter = num === 12 || num === 3 || num === 6 || num === 9;
        return (
          <g
            key={num}
            onClick={() => onPickHour?.(num)}
            className={onPickHour ? "cursor-pointer" : undefined}
          >
            <circle cx={tx} cy={ty} r={isQuarter ? 4 : 2.5} fill={isQuarter ? "#D96B43" : isNight ? "#CBD5E1" : "#68594B"} />
            <circle cx={nx} cy={ny} r="15" fill={highlightHour && hour === num ? (isNight ? "#F6D58E" : "#FEF6E0") : "transparent"} />
            <text
              x={nx}
              y={ny + 6}
              textAnchor="middle"
              fontSize="17"
              fontWeight="800"
              fill={highlightHour && hour === num ? "#D96B43" : isNight ? "#F8FAFC" : "#2B241E"}
            >
              {num}
            </text>
          </g>
        );
      })}

      {showHands && (
        <>
          <g
            transform={`rotate(${minuteAngle} 120 120)`}
            className={onDragTime ? "cursor-grab" : "pointer-events-none"}
            onPointerDown={(e) => {
              if (!onDragTime) return;
              draggingRef.current = "minute";
              try {
                e.currentTarget.setPointerCapture(e.pointerId);
              } catch {
                // Ignore synthetic pointer capture errors
              }
            }}
          >
            <line x1="120" y1="120" x2="120" y2="42" stroke={isNight ? "#7DD3FC" : "#2F72B0"} strokeWidth="6" strokeLinecap="round" />
            {onDragTime && <circle cx="120" cy="46" r="10" fill={isNight ? "#7DD3FC" : "#2F72B0"} fillOpacity="0.28" />}
          </g>

          <g
            transform={`rotate(${hourAngle} 120 120)`}
            className={onDragTime ? "cursor-grab" : "pointer-events-none"}
            onPointerDown={(e) => {
              if (!onDragTime) return;
              draggingRef.current = "hour";
              try {
                e.currentTarget.setPointerCapture(e.pointerId);
              } catch {
                // Ignore synthetic pointer capture errors
              }
            }}
          >
            <line x1="120" y1="120" x2="120" y2="68" stroke="#D96B43" strokeWidth="9" strokeLinecap="round" />
            {onDragTime && <circle cx="120" cy="72" r="10" fill="#D96B43" fillOpacity="0.28" />}
          </g>
        </>
      )}

      <circle cx="120" cy="120" r="8" fill="#2B241E" />
      <circle cx="120" cy="120" r="3.5" fill="#F6D58E" />
    </svg>
  );
}
