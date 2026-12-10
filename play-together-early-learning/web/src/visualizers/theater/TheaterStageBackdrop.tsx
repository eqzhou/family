import type { ReactElement } from "react";
import type { TheaterStageTheme } from "../../types/api";

interface Props {
  theme: TheaterStageTheme;
  curtainKey: number;
}

interface StagePalette {
  sky: string;
  hillBack: string;
  hillFront: string;
  floorTop: string;
  floorBottom: string;
  darkText: boolean;
}

const STAGE_PALETTES: Record<TheaterStageTheme, StagePalette> = {
  sunset: {
    sky: "linear-gradient(180deg, #FFE6BA 0%, #FFF4DC 60%, #F7E1C4 100%)",
    hillBack: "#E5B37E",
    hillFront: "#C68B59",
    floorTop: "#BD7D4C",
    floorBottom: "#8F562E",
    darkText: true,
  },
  meadow: {
    sky: "linear-gradient(180deg, #CBEBFA 0%, #E7F6FD 58%, #DFF4DF 100%)",
    hillBack: "#9BD59A",
    hillFront: "#6BB77B",
    floorTop: "#9B6D44",
    floorBottom: "#734B2A",
    darkText: true,
  },
  pond: {
    sky: "linear-gradient(180deg, #C7E8FA 0%, #E4F5FC 55%, #B8E2F2 100%)",
    hillBack: "#84C59D",
    hillFront: "#5BA9C7",
    floorTop: "#8B6240",
    floorBottom: "#67452B",
    darkText: true,
  },
  magic: {
    sky: "linear-gradient(180deg, #4B3873 0%, #7C5899 54%, #F2B5D4 100%)",
    hillBack: "#614282",
    hillFront: "#483066",
    floorTop: "#7B4E3B",
    floorBottom: "#553224",
    darkText: false,
  },
  picnic: {
    sky: "linear-gradient(180deg, #D5F0DF 0%, #F2FAEE 56%, #E5F5D5 100%)",
    hillBack: "#A3D68D",
    hillFront: "#76BA6B",
    floorTop: "#C67D4E",
    floorBottom: "#935430",
    darkText: true,
  },
  road: {
    sky: "linear-gradient(180deg, #CDE8FB 0%, #F4F9FE 56%, #E6EFE3 100%)",
    hillBack: "#93C48A",
    hillFront: "#6D9F71",
    floorTop: "#7B746E",
    floorBottom: "#57504A",
    darkText: true,
  },
  ocean: {
    sky: "linear-gradient(180deg, #1F5B8C 0%, #2F86B8 54%, #6CC2D9 100%)",
    hillBack: "#22658B",
    hillFront: "#1A4E70",
    floorTop: "#C5A06C",
    floorBottom: "#9C7A4A",
    darkText: false,
  },
  night: {
    sky: "linear-gradient(180deg, #1E2549 0%, #343C6E 58%, #585A8E 100%)",
    hillBack: "#2A3059",
    hillFront: "#1E2244",
    floorTop: "#6F4D3D",
    floorBottom: "#4D3327",
    darkText: false,
  },
};

export function isDarkStageTheme(theme: TheaterStageTheme): boolean {
  return !STAGE_PALETTES[theme].darkText;
}

export function TheaterStageBackdrop({ theme, curtainKey }: Props): ReactElement {
  const pal = STAGE_PALETTES[theme];
  const bulbs = Array.from({ length: 11 }, (_, i) => i);

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden rounded-[22px]">
      {/* Sky backdrop */}
      <div className="absolute inset-0" style={{ background: pal.sky }} />

      {/* Theme-specific atmospheric scenery */}
      {(theme === "night" || theme === "magic") && (
        <svg viewBox="0 0 600 220" preserveAspectRatio="none" className="absolute inset-x-0 top-6 h-44 w-full opacity-80">
          <circle cx="88" cy="48" r="3" fill="#FEF08A" />
          <circle cx="176" cy="34" r="2.5" fill="#FDE68A" />
          <circle cx="290" cy="56" r="2.2" fill="#FFFFFF" />
          <circle cx="430" cy="38" r="3.2" fill="#FEF08A" />
          <circle cx="520" cy="64" r="2.5" fill="#FDE68A" />
          {theme === "night" && (
            <path d="M492 34a22 22 0 1 0 18 33 17 17 0 1 1-18-33Z" fill="#FEF3C7" opacity="0.92" />
          )}
          {theme === "magic" && (
            <path
              d="M110 175 Q300 18 490 175"
              fill="none"
              stroke="rgba(255,235,175,0.45)"
              strokeWidth="10"
              strokeLinecap="round"
            />
          )}
        </svg>
      )}

      {theme === "ocean" && (
        <svg viewBox="0 0 600 220" preserveAspectRatio="none" className="absolute inset-x-0 top-6 h-48 w-full opacity-55">
          <circle cx="95" cy="70" r="9" fill="none" stroke="#E0F7FA" strokeWidth="2" />
          <circle cx="112" cy="46" r="5" fill="none" stroke="#E0F7FA" strokeWidth="1.8" />
          <circle cx="485" cy="82" r="10" fill="none" stroke="#E0F7FA" strokeWidth="2" />
          <circle cx="465" cy="52" r="6" fill="none" stroke="#E0F7FA" strokeWidth="1.8" />
          <path d="M0 110 Q150 92 300 110 T600 110" fill="none" stroke="rgba(224,247,250,0.35)" strokeWidth="4" />
        </svg>
      )}

      {theme === "sunset" && (
        <div
          className="absolute inset-x-0 top-6 h-5 opacity-90"
          style={{
            backgroundImage:
              "repeating-linear-gradient(90deg, #D96B43 0 26px, #FFFDF8 26px 52px)",
            borderBottom: "2px solid rgba(43,36,30,0.16)",
          }}
        />
      )}

      {(theme === "meadow" || theme === "pond" || theme === "picnic" || theme === "road") && (
        <svg viewBox="0 0 600 180" preserveAspectRatio="none" className="absolute inset-x-0 top-6 h-36 w-full opacity-75">
          <g fill="#FFFFFF" opacity="0.82">
            <ellipse cx="115" cy="42" rx="34" ry="14" />
            <ellipse cx="136" cy="36" rx="22" ry="12" />
            <ellipse cx="470" cy="48" rx="38" ry="15" />
            <ellipse cx="448" cy="41" rx="22" ry="11" />
          </g>
        </svg>
      )}

      {/* Layered hills behind the stage */}
      <svg
        viewBox="0 0 600 140"
        preserveAspectRatio="none"
        className="absolute inset-x-0 bottom-16 h-28 w-full"
      >
        <path d="M0 140 L0 64 Q150 18 310 68 T600 54 L600 140 Z" fill={pal.hillBack} opacity="0.72" />
        <path d="M0 140 L0 88 Q180 42 360 92 T600 76 L600 140 Z" fill={pal.hillFront} opacity="0.88" />
      </svg>

      {/* Wooden puppet-theater stage deck */}
      <div
        className="absolute inset-x-0 bottom-0 h-[72px] border-t-2 border-[#2B241E]/25"
        style={{
          background: `linear-gradient(180deg, ${pal.floorTop} 0%, ${pal.floorBottom} 100%)`,
        }}
      >
        <div
          className="h-full w-full opacity-18"
          style={{
            backgroundImage:
              "repeating-linear-gradient(90deg, transparent 0 58px, rgba(43,36,30,0.5) 58px 60px)",
          }}
        />
      </div>

      {/* Slim permanent velvet side wings (purely inside the safe padding margin) */}
      <div
        className="absolute bottom-0 left-0 top-6 z-10 w-3.5 rounded-br-2xl border-r border-[#F6D58E]/55 shadow-md sm:w-5"
        style={{
          background: "linear-gradient(90deg, #6E1818 0%, #9E2A26 55%, #7C1E1D 100%)",
        }}
      />
      <div
        className="absolute bottom-0 right-0 top-6 z-10 w-3.5 rounded-bl-2xl border-l border-[#F6D58E]/55 shadow-md sm:w-5"
        style={{
          background: "linear-gradient(90deg, #7C1E1D 0%, #9E2A26 45%, #6E1818 100%)",
        }}
      />

      {/* Overhead golden marquee lights bar */}
      <div className="absolute inset-x-0 top-0 z-20 flex h-6 items-center justify-between bg-[#5A211F] px-5 shadow-sm">
        {bulbs.map((idx) => (
          <span
            key={idx}
            style={{ animationDelay: `${(idx % 4) * 0.45}s` }}
            className="animate-bulb-twinkle h-2.5 w-2.5 rounded-full bg-[#FEF08A] shadow-[0_0_8px_#FDE047]"
          />
        ))}
      </div>

      {/* Animated opening crimson velvet curtains that slide completely clear off-stage */}
      <div
        key={`curtain-l-${curtainKey}`}
        className="animate-curtain-left absolute bottom-0 left-0 top-6 z-30 w-1/2 border-r-2 border-[#F6D58E]/75 shadow-xl"
        style={{
          background:
            "repeating-linear-gradient(90deg, #8F2525 0 18px, #A93226 18px 34px, #731B1B 34px 44px)",
        }}
      />
      <div
        key={`curtain-r-${curtainKey}`}
        className="animate-curtain-right absolute bottom-0 right-0 top-6 z-30 w-1/2 border-l-2 border-[#F6D58E]/75 shadow-xl"
        style={{
          background:
            "repeating-linear-gradient(90deg, #731B1B 0 10px, #A93226 10px 26px, #8F2525 26px 44px)",
        }}
      />
    </div>
  );
}
