import type { ReactElement } from "react";

export type ShapeId =
  | "circle"
  | "square"
  | "triangle"
  | "star"
  | "rectangle"
  | "oval"
  | "heart";

interface Props {
  shape: ShapeId;
  fill: string;
  size?: number;
  outlineOnly?: boolean;
  rotateDeg?: number;
  scaleFactor?: number;
}

export function ShapeGlyph({
  shape,
  fill,
  size = 68,
  outlineOnly = false,
  rotateDeg = 0,
  scaleFactor = 1,
}: Props): ReactElement {
  const f = outlineOnly ? "#FAF6EE" : fill;
  const stroke = outlineOnly ? "#68594B" : "#2B241E";
  const dash = outlineOnly ? "6 5" : undefined;
  const transform =
    rotateDeg !== 0 || scaleFactor !== 1
      ? `rotate(${rotateDeg} 40 40) translate(40 40) scale(${scaleFactor}) translate(-40 -40)`
      : undefined;

  return (
    <svg width={size} height={size} viewBox="0 0 80 80" aria-hidden="true">
      <g transform={transform}>
        {shape === "circle" && (
          <circle cx="40" cy="40" r="30" fill={f} stroke={stroke} strokeWidth="4" strokeDasharray={dash} />
        )}
        {shape === "square" && (
          <rect x="13" y="13" width="54" height="54" rx="7" fill={f} stroke={stroke} strokeWidth="4" strokeDasharray={dash} />
        )}
        {shape === "rectangle" && (
          <rect x="6" y="21" width="68" height="38" rx="6" fill={f} stroke={stroke} strokeWidth="4" strokeDasharray={dash} />
        )}
        {shape === "oval" && (
          <ellipse cx="40" cy="40" rx="32" ry="21" fill={f} stroke={stroke} strokeWidth="4" strokeDasharray={dash} />
        )}
        {shape === "triangle" && (
          <polygon points="40,10 70,66 10,66" fill={f} stroke={stroke} strokeWidth="4" strokeLinejoin="round" strokeDasharray={dash} />
        )}
        {shape === "star" && (
          <polygon points="40,8 49,30 72,32 54,48 60,70 40,58 20,70 26,48 8,32 31,30" fill={f} stroke={stroke} strokeWidth="4" strokeLinejoin="round" strokeDasharray={dash} />
        )}
        {shape === "heart" && (
          <path
            d="M40 68 C22 54 10 42 10 27 C10 16 19 10 28 10 C34 10 38 14 40 19 C42 14 46 10 52 10 C61 10 70 16 70 27 C70 42 58 54 40 68 Z"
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
            <path d="M35 47q5 5 10 0" stroke="#2B241E" strokeWidth="3" fill="none" strokeLinecap="round" />
          </>
        )}
      </g>
    </svg>
  );
}
