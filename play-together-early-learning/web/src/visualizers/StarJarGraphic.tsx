import { type ReactElement, useId } from "react";
import type { StarJarSkinId } from "../types/w4a";

interface Props {
  fillPct: number;
  skin?: StarJarSkinId;
  size?: number;
}

interface SkinPalette {
  lidFill: string;
  rimFill: string;
  glassFill: string;
  stroke: string;
  waveBack: string;
  waveFront: string;
  starA: string;
  starB: string;
  sparkle: string;
  glow: string;
}

const SKIN_PALETTES: Record<StarJarSkinId, SkinPalette> = {
  honey: {
    lidFill: "#D5A36A",
    rimFill: "#F3EAD8",
    glassFill: "#FFFDF8",
    stroke: "#2B241E",
    waveBack: "#FCE39E",
    waveFront: "#F6C453",
    starA: "#D89216",
    starB: "#D96B43",
    sparkle: "#FFFDF8",
    glow: "rgba(216,146,22,0.24)",
  },
  galaxy: {
    lidFill: "#64748B",
    rimFill: "#CBD5E1",
    glassFill: "#1E1B4B",
    stroke: "#1E1B4B",
    waveBack: "#312E81",
    waveFront: "#5B21B6",
    starA: "#FDE047",
    starB: "#7DD3FC",
    sparkle: "#FFFFFF",
    glow: "rgba(79,70,229,0.34)",
  },
  rainbow: {
    lidFill: "#FFFFFF",
    rimFill: "#FCE7F3",
    glassFill: "#FFFDFB",
    stroke: "#4C328A",
    waveBack: "#FDE68A",
    waveFront: "#F9A8D4",
    starA: "#EC4899",
    starB: "#38BDF8",
    sparkle: "#FFFFFF",
    glow: "rgba(236,72,153,0.24)",
  },
  moon: {
    lidFill: "#4C368A",
    rimFill: "#E2DAF7",
    glassFill: "#2A2447",
    stroke: "#2A2447",
    waveBack: "#4C368A",
    waveFront: "#6D58B3",
    starA: "#FEF08A",
    starB: "#FDE68A",
    sparkle: "#FFFBEB",
    glow: "rgba(109,88,179,0.34)",
  },
};

export function getJarSkinTitle(skin: StarJarSkinId): string {
  switch (skin) {
    case "galaxy":
      return "银河星瓶";
    case "rainbow":
      return "彩虹云罐";
    case "moon":
      return "月亮灯笼";
    default:
      return "森林蜜罐";
  }
}

export function StarJarGraphic({
  fillPct,
  skin = "honey",
  size = 78,
}: Props): ReactElement {
  const uid = useId().replace(/:/g, "");
  const clipId = `jar-clip-${uid}`;
  const gradId = `jar-rain-${uid}`;
  const p = SKIN_PALETTES[skin] ?? SKIN_PALETTES.honey;
  const clamped = Math.max(10, Math.min(100, fillPct));
  const liquidHeight = Math.round((clamped / 100) * 64);
  const liquidY = 92 - liquidHeight;
  const height = Math.round(size * (102 / 78));

  return (
    <svg
      width={size}
      height={height}
      viewBox="0 0 78 102"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
      style={{ filter: `drop-shadow(0 6px 12px ${p.glow})` }}
    >
      <defs>
        <clipPath id={clipId}>
          <rect x="13" y="26" width="52" height="66" rx="16" />
        </clipPath>
        {skin === "rainbow" && (
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#A5F3FC" />
            <stop offset="35%" stopColor="#FBCFE8" />
            <stop offset="70%" stopColor="#FDE68A" />
            <stop offset="100%" stopColor="#BBF7D0" />
          </linearGradient>
        )}
      </defs>

      {skin === "moon" && (
        <path
          d="M28 11 C28 3, 50 3, 50 11"
          stroke="#FDE68A"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
      )}
      {skin === "rainbow" ? (
        <path
          d="M21 18a7 7 0 0 1 11-5 8 8 0 0 1 14 0 7 7 0 0 1 11 5z"
          fill="#FFFFFF"
          stroke={p.stroke}
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
      ) : (
        <rect
          x="24"
          y="6"
          width="30"
          height="12"
          rx="4"
          fill={p.lidFill}
          stroke={p.stroke}
          strokeWidth="2.4"
        />
      )}

      <rect
        x="20"
        y="17"
        width="38"
        height="7"
        rx="3.5"
        fill={p.rimFill}
        stroke={p.stroke}
        strokeWidth="2.4"
      />
      <rect
        x="11"
        y="24"
        width="56"
        height="70"
        rx="18"
        fill={p.glassFill}
        stroke={p.stroke}
        strokeWidth="2.6"
      />

      <g clipPath={`url(#${clipId})`}>
        {skin === "galaxy" && (
          <>
            <circle cx="26" cy="36" r="1.4" fill="#FFFFFF" opacity="0.9" />
            <circle cx="52" cy="33" r="1.2" fill="#BAE6FD" opacity="0.85" />
            <circle cx="38" cy="41" r="1.6" fill="#FDE047" opacity="0.9" />
          </>
        )}
        <rect
          x="11"
          y={liquidY}
          width="56"
          height={liquidHeight + 6}
          fill={skin === "rainbow" ? `url(#${gradId})` : p.waveBack}
        />
        <path
          d={`M11 ${liquidY} Q25 ${liquidY - 5} 39 ${liquidY} T67 ${liquidY} L67 96 L11 96 Z`}
          fill={skin === "rainbow" ? `url(#${gradId})` : p.waveFront}
          opacity={skin === "rainbow" ? "0.92" : "0.75"}
        />
        {skin === "moon" ? (
          <path
            d="M44 45a11 11 0 1 0 0 21 9 9 0 0 1 0-21z"
            fill="#FEF08A"
          />
        ) : (
          <path
            d="M29 66l2.4 4.8 5.3.8-3.8 3.7.9 5.3-4.8-2.5-4.8 2.5.9-5.3-3.8-3.7 5.3-.8L29 66z"
            fill={p.starA}
          />
        )}
        <path
          d="M49 54l1.9 3.8 4.2.6-3 3 .7 4.2-3.8-2-3.8 2 .7-4.2-3-3 4.2-.6L49 54z"
          fill={p.starB}
        />
        <circle cx="43" cy="79" r="3" fill={p.sparkle} opacity="0.85" />
        {skin === "galaxy" && <circle cx="24" cy="52" r="2" fill="#E0E7FF" opacity="0.8" />}
      </g>
      <path
        d="M20 34v44"
        stroke="#FFFFFF"
        strokeWidth="3.2"
        strokeLinecap="round"
        opacity={skin === "galaxy" || skin === "moon" ? "0.38" : "0.8"}
      />
    </svg>
  );
}
