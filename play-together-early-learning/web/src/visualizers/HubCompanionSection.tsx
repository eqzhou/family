import { Volume2 } from "lucide-react";
import type { ReactElement } from "react";
import type { StudioCardDef, StudioChoice } from "../data/studioCatalog";
import { speakText } from "../speech/speechBridge";
import { playTapPop } from "../speech/soundEffects";
import { TokenIllustration } from "./SvgIcons";

export interface CompanionGroupRow {
  heading: string;
  ids: StudioChoice[];
}

interface Props {
  rows: CompanionGroupRow[];
  allCards: Record<StudioChoice, StudioCardDef>;
  lastStudio?: StudioChoice;
  onSelectStudio: (choice: StudioChoice) => void;
}

export function HubCompanionSection({
  rows,
  allCards,
  lastStudio,
  onSelectStudio,
}: Props): ReactElement {
  return (
    <div className="flex flex-col gap-5">
      {rows.map((row) => (
        <section key={row.heading} className="flex flex-col gap-2.5">
          <h2 className="px-1 text-sm font-extrabold text-[#68594B]">{row.heading}</h2>
          <div
            className={`grid grid-cols-1 gap-3.5 ${
              row.ids.length === 4
                ? "sm:grid-cols-2"
                : row.ids.length >= 3
                  ? "sm:grid-cols-3"
                  : "sm:grid-cols-2"
            }`}
          >
            {row.ids.map((id) => {
              const st = allCards[id];
              const isLastStudio = lastStudio === st.id;
              return (
                <div
                  key={st.id}
                  className={`paper-card paper-card-hover group relative rounded-3xl p-4 ${st.cardBg}`}
                >
                  <button
                    type="button"
                    aria-label={`听一听${st.title}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      playTapPop();
                      void speakText(st.voiceLabel, "zh-CN", { style: "story_zh" });
                    }}
                    className="absolute right-3 top-3 z-10 flex h-11 w-11 items-center justify-center rounded-full border border-[#2B241E]/15 bg-white/90 text-[#68594B] transition hover:bg-[#F6D58E] hover:text-[#2B241E]"
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      playTapPop();
                      onSelectStudio(st.id);
                    }}
                    className="flex w-full items-center gap-3.5 pr-11 text-left"
                  >
                    <TokenIllustration iconKey={st.artIcon} size={62} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-lg font-extrabold text-[#2B241E]">{st.title}</span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${st.badgeBg}`}
                        >
                          {st.badge}
                        </span>
                        {isLastStudio && (
                          <span className="rounded-full bg-[#DDF2E5] px-2 py-0.5 text-[10px] font-extrabold text-[#225C3E]">
                            上次
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-xs font-semibold text-[#68594B]">
                        {st.subtitle}
                      </p>
                    </div>
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
