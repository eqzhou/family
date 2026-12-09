import { type CSSProperties, type ReactElement, useEffect, useState } from "react";

interface Props {
  burstKey: number;
}

const PARTICLES = [
  { dx: "-95px", dy: "-85px", rot: "-140deg", color: "#F2B01E", glyph: "★" },
  { dx: "-55px", dy: "-115px", rot: "95deg", color: "#D96B43", glyph: "✦" },
  { dx: "-15px", dy: "-125px", rot: "-90deg", color: "#388660", glyph: "★" },
  { dx: "25px", dy: "-120px", rot: "130deg", color: "#2F72B0", glyph: "✦" },
  { dx: "68px", dy: "-105px", rot: "-115deg", color: "#E46C9A", glyph: "★" },
  { dx: "105px", dy: "-75px", rot: "160deg", color: "#F2B01E", glyph: "✦" },
  { dx: "-110px", dy: "-35px", rot: "110deg", color: "#388660", glyph: "●" },
  { dx: "112px", dy: "-30px", rot: "-125deg", color: "#D96B43", glyph: "●" },
  { dx: "-72px", dy: "-58px", rot: "145deg", color: "#7F5DC7", glyph: "★" },
  { dx: "75px", dy: "-55px", rot: "-155deg", color: "#F2B01E", glyph: "★" },
];

export function CelebrationBurst({ burstKey }: Props): ReactElement | null {
  const [active, setActive] = useState(false);

  useEffect(() => {
    if (burstKey <= 0) return;
    setActive(true);
    const timer = window.setTimeout(() => setActive(false), 980);
    return () => window.clearTimeout(timer);
  }, [burstKey]);

  if (!active) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-1/3 z-50 flex items-center justify-center"
    >
      <div className="relative h-0 w-0">
        {PARTICLES.map((p, idx) => (
          <span
            key={`${burstKey}-${idx}`}
            style={
              {
                "--dx": p.dx,
                "--dy": p.dy,
                "--rot": p.rot,
                color: p.color,
              } as CSSProperties
            }
            className="animate-burst absolute -left-3 -top-3 text-2xl font-extrabold drop-shadow-sm sm:text-3xl"
          >
            {p.glyph}
          </span>
        ))}
      </div>
    </div>
  );
}
