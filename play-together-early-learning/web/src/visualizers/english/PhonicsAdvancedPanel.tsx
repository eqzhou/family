import { type ReactElement, useState } from "react";
import { DIGRAPH_CARDS, MAGIC_E_PAIRS } from "../../data/phonicsExtraData";
import { speakSequence, speakText } from "../../speech/speechBridge";
import { playTapPop } from "../../speech/soundEffects";
import { TokenIllustration } from "../SvgIcons";

export function PhonicsAdvancedPanel(): ReactElement {
  const [flippedMagicIds, setFlippedMagicIds] = useState<Record<string, boolean>>({});
  const [activeDigraph, setActiveDigraph] = useState<"sh" | "ch" | "th" | "ck">("sh");
  const digraphDef = DIGRAPH_CARDS.find((d) => d.digraph === activeDigraph) ?? DIGRAPH_CARDS[0];

  return (
    <div className="flex w-full flex-col gap-5">
      <div className="rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-extrabold text-[#2B241E]">
            二合字母好朋友（sh / ch / th / ck）
          </h3>
          <div className="flex gap-1.5">
            {DIGRAPH_CARDS.map((d) => (
              <button
                key={d.digraph}
                type="button"
                onClick={() => {
                  playTapPop();
                  setActiveDigraph(d.digraph);
                  void speakText(d.soundCueTts, "en-US", { style: "phonics_clear" });
                }}
                className={`rounded-full border-2 border-[#2B241E] px-3.5 py-1 text-sm font-extrabold ${
                  activeDigraph === d.digraph ? "bg-[#F6D58E]" : "bg-white"
                }`}
              >
                {d.digraph}
              </button>
            ))}
          </div>
        </div>
        <p className="mb-3 text-xs font-bold text-[#68594B]">
          {digraphDef.ipa} · {digraphDef.tipZh}
        </p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {digraphDef.examples.map((ex) => (
            <button
              key={ex.word}
              type="button"
              onClick={() => {
                playTapPop();
                void speakSequence([
                  { text: ex.word, lang: "en-US", style: "phonics_clear" },
                  { text: ex.sentence, lang: "en-US", style: "story_en" },
                ]);
              }}
              className="flex flex-col items-center gap-1.5 rounded-2xl border-2 border-[#2B241E]/25 bg-[#FAF6EE] p-3 text-center hover:bg-[#FFF9EB]"
            >
              <div className="relative">
                <TokenIllustration iconKey={ex.iconKey} size={58} />
                {ex.badgeEmoji && (
                  <span className="absolute -bottom-1 -right-2 text-lg" aria-hidden="true">
                    {ex.badgeEmoji}
                  </span>
                )}
              </div>
              <span className="text-lg font-extrabold text-[#2B241E]">{ex.word}</span>
              <span className="text-[11px] font-semibold text-[#68594B]">{ex.sentence}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-3xl border-2 border-[#2B241E] bg-[#F5F3FF] p-5">
        <h3 className="mb-3 text-base font-extrabold text-[#312E81]">
          Magic-E 魔法翻转卡（点卡片变长元音！）
        </h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {MAGIC_E_PAIRS.map((pair) => {
            const flipped = Boolean(flippedMagicIds[pair.id]);
            return (
              <button
                key={pair.id}
                type="button"
                onClick={() => {
                  playTapPop();
                  setFlippedMagicIds((prev) => ({ ...prev, [pair.id]: !flipped }));
                  void speakSequence([
                    { text: pair.cvc, lang: "en-US", style: "phonics_clear" },
                    { text: pair.cvce, lang: "en-US", style: "phonics_clear" },
                  ]);
                }}
                className={`flex items-center justify-between gap-3 rounded-2xl border-2 p-4 text-left transition ${
                  flipped ? "border-[#6366F1] bg-white" : "border-[#2B241E]/25 bg-white/80"
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className="relative">
                    <TokenIllustration
                      iconKey={flipped ? pair.iconKeyCvce : pair.iconKeyCvc}
                      size={56}
                    />
                    <span className="absolute -bottom-1 -right-1 text-lg" aria-hidden="true">
                      {flipped ? pair.badgeCvce : pair.badgeCvc}
                    </span>
                  </div>
                  <div>
                    <p className="text-2xl font-extrabold text-[#2B241E]">
                      {pair.cvc} →{" "}
                      <span className={flipped ? "text-[#6366F1] underline" : "opacity-50"}>
                        {pair.cvce}
                      </span>
                    </p>
                    <p className="mt-0.5 text-[11px] font-bold text-[#68594B]">{pair.tipZh}</p>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
