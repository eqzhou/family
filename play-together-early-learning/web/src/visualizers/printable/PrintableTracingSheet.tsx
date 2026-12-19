import type { ReactElement } from "react";
import type { PrintableTracingItem } from "../../types/api";
import { TokenIllustration } from "../SvgIcons";

interface Props {
  items: PrintableTracingItem[];
  difficulty: number;
}

function DashedGlyphBox({
  glyph,
  secondary,
  faint,
}: {
  glyph: string;
  secondary?: string;
  faint?: boolean;
}): ReactElement {
  const label = secondary ? `${glyph}${secondary}` : glyph;
  const fontSize = label.length >= 2 ? 32 : 42;
  return (
    <svg viewBox="0 0 88 62" className="h-14 w-20 shrink-0 rounded-lg border border-[#2B241E]/35 bg-white" aria-hidden="true">
      <line x1="6" y1="14" x2="82" y2="14" stroke="#CBD5E1" strokeWidth="1" strokeDasharray="3 3" />
      <line x1="6" y1="31" x2="82" y2="31" stroke="#CBD5E1" strokeWidth="1" strokeDasharray="2 4" />
      <line x1="6" y1="48" x2="82" y2="48" stroke="#94A3B8" strokeWidth="1.2" />
      <text
        x="44"
        y="46"
        textAnchor="middle"
        fontSize={fontSize}
        fontWeight="800"
        fill="none"
        stroke={faint ? "#CBD5E1" : "#64748B"}
        strokeWidth="1.6"
        strokeDasharray="3 2.5"
      >
        {label}
      </text>
      {!faint && (
        <path d="M10 12 L16 12 M13 9 L16 12 L13 15" fill="none" stroke="#D96B43" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      )}
    </svg>
  );
}

export function PrintableTracingSheet({ items, difficulty }: Props): ReactElement {
  const numbers = items.filter((item) => item.kind === "number");
  const letters = items.filter((item) => item.kind === "letter");
  const isAdvanced = difficulty >= 2;

  return (
    <div className="flex flex-col gap-5">
      {numbers.length > 0 && (
        <section>
          <h2 className="mb-2.5 text-lg font-extrabold">
            0–20 数字虚线描红（{isAdvanced ? "进阶：独立书写练格" : "启蒙：带起笔箭头"}）
          </h2>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {numbers.map((item) => (
              <div
                key={`num-${item.glyph}`}
                className="worksheet-question flex items-center gap-2 rounded-xl border border-[#2B241E]/35 p-2"
              >
                <span className="w-8 text-center text-2xl font-extrabold text-[#111111]">
                  {item.glyph}
                </span>
                <DashedGlyphBox glyph={item.glyph} />
                <DashedGlyphBox glyph={item.glyph} faint={isAdvanced} />
                <span className="flex-1 text-[11px] font-semibold leading-snug text-[#68594B]">
                  {item.stroke_hint}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {letters.length > 0 && (
        <section>
          <h2 className="mb-2.5 text-lg font-extrabold">
            A–Z 字母描红与配图词（{isAdvanced ? "进阶：少提示临摹" : "启蒙：虚线跟写"}）
          </h2>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {letters.map((item) => (
              <div
                key={`ltr-${item.glyph}`}
                className="worksheet-question flex items-center gap-2 rounded-xl border border-[#2B241E]/35 p-2"
              >
                {item.icon_key && (
                  <div className="flex w-11 shrink-0 flex-col items-center">
                    <TokenIllustration iconKey={item.icon_key} size={30} />
                    <span className="text-[10px] font-bold text-[#68594B]">{item.vocab_word}</span>
                  </div>
                )}
                <DashedGlyphBox glyph={item.glyph} secondary={item.secondary_glyph} />
                <DashedGlyphBox glyph={item.glyph} secondary={item.secondary_glyph} faint={isAdvanced} />
                <span className="flex-1 text-[11px] font-semibold leading-snug text-[#68594B]">
                  {item.stroke_hint}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
