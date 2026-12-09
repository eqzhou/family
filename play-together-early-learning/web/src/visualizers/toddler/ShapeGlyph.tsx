import type { ReactElement } from "react";

export type ShapeId = "circle" | "square" | "triangle" | "star";

interface Props {
  shape: ShapeId;
  fill: string;
  size?: number;
  outlineOnly?: boolean;
}

export function ShapeGlyph({
  shape,
  fill,
  size = 68,
  outlineOnly = false,
}: Props): ReactElement {
  const f = outlineOnly ? "#FAF6EE" : fill;
  const stroke = outlineOnly ? "#68594B" : "#2B241E";
  const dash = outlineOnly ? "6 5" : undefined;

  return (
    <svg width={size} height={size} viewBox="0 0 80 80" aria-hidden="true">
      {shape === "circle" && (
        <circle
          cx="40"
          cy="40"
          r="30"
          fill={f}
          stroke={stroke}
          strokeWidth="4"
          strokeDasharray={dash}
        />
      )}
      {shape === "square" && (
        <rect
          x="12"
          y="12"
          width="56"
          height="56"
          rx="8"
          fill={f}
          stroke={stroke}
          strokeWidth="4"
          strokeDasharray={dash}
        />
      )}
      {shape === "triangle" && (
        <polygon
          points="40,10 70,66 10,66"
          fill={f}
          stroke={stroke}
          strokeWidth="4"
          strokeLinejoin="round"
          strokeDasharray={dash}
        />
      )}
      {shape === "star" && (
        <polygon
          points="40,8 49,30 72,32 54,48 60,70 40,58 20,70 26,48 8,32 31,30"
          fill={f}
          stroke={stroke}
          strokeWidth="4"
          strokeLinejoin="round"
          strokeDasharray={dash}
        />
      )}
      {!outlineOnly && (
        <>
          <circle cx="32" cy="39" r="3" fill="#2B241E" />
          <circle cx="48" cy="39" r="3" fill="#2B241E" />
          <path
            d="M35 47q5 5 10 0"
            stroke="#2B241E"
            strokeWidth="3"
            fill="none"
            strokeLinecap="round"
          />
        </>
      )}
    </svg>
  );
}
