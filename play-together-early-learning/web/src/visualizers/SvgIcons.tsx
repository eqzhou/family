import { type ReactElement, useEffect, useState } from "react";

interface IllustrationProps {
  iconKey: string;
  size?: number;
  tintHex?: string;
}

const ILLUSTRATION_VERSION = "4";

const ILLUSTRATION_KEYS = new Set<string>([
  // Animals (13)
  "duck",
  "rabbit",
  "dino",
  "cat",
  "dog",
  "bear",
  "frog",
  "pig",
  "hen",
  "fox",
  "bug",
  "fish",
  "bird",
  // Food, Nature & Objects (13)
  "apple",
  "banana",
  "strawberry",
  "milk",
  "egg",
  "sun",
  "star",
  "star_blue",
  "car",
  "bus",
  "cup",
  "hat",
  "box",
  // TPR Actions & Body (8)
  "jump",
  "clap",
  "run",
  "stop",
  "spin",
  "sleep",
  "nose",
  "hands",
  // Pure Colors (8)
  "color_red",
  "color_blue",
  "color_yellow",
  "color_green",
  "color_orange",
  "color_pink",
  "color_purple",
  "color_brown",
  // Storybook Wooden Numerals (10)
  "num_1",
  "num_2",
  "num_3",
  "num_4",
  "num_5",
  "num_6",
  "num_7",
  "num_8",
  "num_9",
  "num_10",
  // Mascot (1) & Pure Phonics Anchor Art (10)
  "robot_bobo",
  "goat",
  "igloo",
  "kite",
  "lion",
  "octopus",
  "queen",
  "umbrella",
  "van",
  "watermelon",
  "zebra",
  // Studio Emblems & Storybook Hero Vignettes (7)
  "studio_clock",
  "studio_storybook",
  "studio_palette",
  "trophy_crown",
  "hero_sister_scene",
  "hero_brother_scene",
  "hero_family_banner",
  // Family & Body (10)
  "mom",
  "dad",
  "baby",
  "sister",
  "brother",
  "grandma",
  "grandpa",
  "ear",
  "mouth",
  "head",
]);

function resolveIllustrationKey(iconKey: string, tintHex?: string): string {
  if (iconKey === "star" && tintHex && tintHex.trim().toLowerCase() === "#3578b8") {
    return "star_blue";
  }
  return ILLUSTRATION_KEYS.has(iconKey) ? iconKey : "star";
}

function FallbackStarSvg({ size, tintHex }: { size: number; tintHex?: string }): ReactElement {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <path
        d="M32 9l7 14 15 2-11 11 3 15-14-7-14 7 3-15-11-11 15-2z"
        fill={tintHex ?? "#F4B93B"}
        stroke="#2B241E"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function TokenIllustration({
  iconKey,
  size = 48,
  tintHex,
}: IllustrationProps): ReactElement {
  const assetKey = resolveIllustrationKey(iconKey, tintHex);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [assetKey]);

  if (failed) {
    return <FallbackStarSvg size={size} tintHex={tintHex} />;
  }

  return (
    <img
      src={`/illustrations/${assetKey}.webp?v=${ILLUSTRATION_VERSION}`}
      alt=""
      aria-hidden="true"
      width={size}
      height={size}
      draggable={false}
      decoding="async"
      onError={() => setFailed(true)}
      style={{ width: size, height: size }}
      className="pointer-events-none shrink-0 select-none object-contain drop-shadow-[0_2px_4px_rgba(43,36,30,0.12)]"
    />
  );
}

export function RobotBoboMascot({ size = 56 }: { size?: number }): ReactElement {
  return <TokenIllustration iconKey="robot_bobo" size={size} />;
}
