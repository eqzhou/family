import { ArrowRight } from "lucide-react";
import type { StudioCardDef, StudioChoice } from "../data/studioCatalog";
import type { HubRow } from "../services/hubTopics";
import { playTapPop } from "../speech/soundEffects";
import { ReadAloudButton } from "./ReadAloudButton";
import { TokenIllustration } from "./SvgIcons";

interface Props {
  rows: HubRow[];
  allCards: Record<StudioChoice, StudioCardDef>;
  lastStudio?: StudioChoice;
  onSelectStudio: (choice: StudioChoice) => void;
}

export function HubCompanionSection({ rows, allCards, lastStudio, onSelectStudio }: Props) {
  if (!rows.length) return null;
  return (
    <div className="flex flex-col gap-5">
      {rows.map(({ heading, ids }) => (
        <section key={ids[0]} className="flex flex-col gap-2.5">
          {heading && <h2 className="px-1 text-base font-extrabold text-[#544636]">{heading}</h2>}
          <div className={`grid gap-3 ${ids.length > 1 ? "md:grid-cols-2" : ""}`}>
            {ids.map(id => (
              <HubStudioCard key={id} card={allCards[id]} last={lastStudio === id} onSelect={onSelectStudio} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

interface CardProps {
  card: StudioCardDef;
  last: boolean;
  featured?: boolean;
  onSelect: Props["onSelectStudio"];
}

export function HubStudioCard({ card, last, featured = false, onSelect }: CardProps) {
  return (
    <div className={`paper-card group flex min-w-0 gap-2 rounded-3xl p-3 sm:p-4 ${featured ? "items-start" : "items-center"} ${card.cardBg}`}>
      <button type="button" onClick={() => { playTapPop(); onSelect(card.id); }}
        className="flex min-w-0 flex-1 items-center gap-2.5 self-stretch rounded-2xl text-left sm:gap-4">
        <span className={`shrink-0 motion-safe:transition-transform motion-safe:group-hover:scale-105 ${featured
          ? "[&>img]:size-[clamp(3.75rem,18vw,5.5rem)]!" : "[&>img]:size-14! sm:[&>img]:size-16!"}`}>
          <TokenIllustration iconKey={card.artIcon} size={featured ? 88 : 64} />
        </span>
        <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
          <span className="flex flex-wrap items-center gap-1.5 text-xs font-bold">
            <span className={`rounded-full px-2 py-0.5 ${card.badgeBg}`}>{card.badge}</span>
            {last && <span className="text-[#225C3E]">上次玩过</span>}
          </span>
          <span className={`mt-1 block font-extrabold leading-tight ${featured ? "text-xl sm:text-2xl" : "text-lg"}`}>{card.title}</span>
          <span className="mt-1 block text-sm font-medium leading-snug text-[#68594B]">{card.subtitle}</span>
          {featured && (
            <span className="mt-2 inline-flex items-center gap-1 text-sm font-extrabold text-[#24583F]">
              开始玩 <ArrowRight aria-hidden className="size-4" />
            </span>
          )}
        </span>
      </button>
      <ReadAloudButton label={`听一听${card.title}`} prompt={card.voiceLabel} />
    </div>
  );
}
