import { LayoutGrid } from "lucide-react";
import { type TopicFilter, type TOPICS } from "../services/hubTopics";
import { TokenIllustration } from "./SvgIcons";

interface Props {
  topics: readonly (typeof TOPICS[number])[];
  selected: TopicFilter;
  onSelect: (topic: TopicFilter) => void;
}

export function HubTopicPicker({ topics, selected, onSelect }: Props) {
  if (topics.length < 2) return null;
  const choices = [{ id: "all", label: "全部", art: null } as const, ...topics];
  return (
    <div role="group" aria-label="选择活动分类"
      className="grid auto-cols-fr grid-flow-col gap-1 rounded-[1.4rem] border border-[#E6DAC5] bg-[#FFFDF8] p-1 shadow-xs sm:gap-2 sm:p-1.5">
      {choices.map(({ id, label, art }) => (
        <button key={id} type="button" aria-pressed={id === selected}
          onClick={() => onSelect(id)}
          className={`flex min-h-16 min-w-0 flex-col items-center justify-center gap-1 rounded-2xl text-sm font-extrabold sm:min-h-14 sm:flex-row sm:gap-2 sm:text-base ${id === selected
            ? "bg-[#28654C] text-white shadow-sm" : "text-[#584939] hover:bg-[#F8F2E6]"}`}>
          {art ? <TokenIllustration iconKey={art} size={30} /> : <LayoutGrid aria-hidden className="size-6" />}
          {label}
        </button>
      ))}
    </div>
  );
}
