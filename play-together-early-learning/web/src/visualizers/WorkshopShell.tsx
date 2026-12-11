import { ArrowLeft, Star } from "lucide-react";
import { type ReactElement, type ReactNode, useEffect } from "react";
import { stopSpeaking } from "../speech/speechBridge";
import { playTapPop } from "../speech/soundEffects";
import { CelebrationBurst } from "./CelebrationBurst";
import { TokenIllustration } from "./SvgIcons";

export interface WorkshopTabDef<T extends string> {
  id: T;
  title: string;
  desc: string;
  artIcon: string;
}

interface Props<T extends string> {
  workshopTitle: string;
  starLabel: string;
  stars: number;
  totalStars?: number;
  cappedNote?: string;
  burstKey: number;
  tabs: Array<WorkshopTabDef<T>>;
  activeTab: T;
  onSelectTab: (tabId: T) => void;
  onBack: () => void;
  children: ReactNode;
}

export function WorkshopShell<T extends string>({
  workshopTitle,
  starLabel,
  stars,
  totalStars,
  cappedNote = "",
  burstKey,
  tabs,
  activeTab,
  onSelectTab,
  onBack,
  children,
}: Props<T>): ReactElement {
  useEffect(() => () => stopSpeaking(), []);

  return (
    <div className="mx-auto flex min-h-screen max-w-4xl flex-col gap-5 px-4 pb-10 pt-3 sm:px-8 sm:pt-5">
      <CelebrationBurst burstKey={burstKey} />

      <header className="sticky top-2 z-20 flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[#2B241E]/12 bg-[#FAF5EB]/90 px-3.5 py-2.5 shadow-[0_6px_20px_-8px_rgba(74,52,30,0.14)] backdrop-blur-md">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              playTapPop();
              stopSpeaking();
              onBack();
            }}
            className="tactile-btn inline-flex items-center gap-1.5 rounded-xl border-[#2B241E]/25 bg-[#FFFDF8] px-3.5 py-1.5 text-sm font-extrabold text-[#2B241E] hover:bg-[#F3EAD8]"
          >
            <ArrowLeft className="h-4 w-4" /> 工坊
          </button>
          <span className="hidden text-base font-extrabold text-[#2B241E] sm:inline">
            {workshopTitle}
          </span>
        </div>

        <div
          key={`star-${burstKey}`}
          className={`inline-flex items-center gap-1.5 rounded-full border-2 border-[#D89216]/45 bg-[#FEF6E0] px-4 py-1.5 text-sm font-extrabold text-[#7D520A] shadow-2xs ${
            burstKey > 0 ? "animate-star-bump" : ""
          }`}
        >
          <Star className="h-4 w-4 fill-[#D89216] text-[#D89216]" />
          <span>
            {totalStars !== undefined
              ? `星罐 ${totalStars}${stars > 0 ? `（本次 +${stars}）` : ""}`
              : `${starLabel} × ${stars}`}
          </span>
        </div>
      </header>

      {cappedNote && (
        <div className="rounded-2xl border border-[#D89216]/35 bg-[#FEF6E0] px-4 py-2 text-center text-xs font-extrabold text-[#7D520A]">
          {cappedNote}
        </div>
      )}

      <nav className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                playTapPop();
                if (tab.id !== activeTab) {
                  stopSpeaking();
                }
                onSelectTab(tab.id);
              }}
              className={`tactile-btn flex items-center gap-2.5 rounded-2xl p-3 text-left ${
                active
                  ? "border-[#2B241E] bg-[#F6D58E] shadow-[0_8px_18px_-8px_rgba(216,146,22,0.45)]"
                  : "border-[#2B241E]/18 bg-[#FFFDF8] hover:bg-[#FFF9EB]"
              }`}
            >
              <TokenIllustration iconKey={tab.artIcon} size={42} />
              <div className="min-w-0">
                <div className="truncate text-sm font-extrabold text-[#2B241E]">{tab.title}</div>
                <div className="truncate text-[11px] font-semibold text-[#68594B]">{tab.desc}</div>
              </div>
            </button>
          );
        })}
      </nav>

      <main className="paper-card flex-1 rounded-3xl p-4 sm:p-6">{children}</main>
    </div>
  );
}
