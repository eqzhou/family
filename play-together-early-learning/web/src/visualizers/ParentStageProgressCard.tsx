import type { ReactElement } from "react";
import type { StageProgressInfo } from "../types/learning";

interface Props {
  label: string;
  info: StageProgressInfo;
  accentColor: string;
}

export function ParentStageProgressCard({ label, info, accentColor }: Props): ReactElement {
  return (
    <div className="flex flex-1 min-w-[200px] flex-col gap-1 rounded-xl border border-[#2B241E]/12 bg-white px-3 py-2 text-xs">
      <div className="flex items-center justify-between gap-2 font-extrabold text-[#2B241E]">
        <span>{label}：{info.current_stage}</span>
        <span className="text-[11px] text-[#68594B]">
          {info.next_stage
            ? `${info.mastered_count}/${info.required_count} → ${info.next_stage}`
            : `已达最高阶 (${info.mastered_count} 项)`}
        </span>
      </div>
      <p className="text-[11px] font-semibold leading-snug text-[#68594B]">{info.goal_zh}</p>
      <div className="mt-0.5 h-2 w-full overflow-hidden rounded-full bg-[#FAF5EB]">
        <div
          className="h-full rounded-full transition-all"
          style={{ width: `${info.percent}%`, backgroundColor: accentColor }}
        />
      </div>
      {info.held_by_struggle && (
        <span className="text-[10px] font-bold text-[#D96B43]">
          当前阶段尚有待巩固项，巩固稳固后自动晋级
        </span>
      )}
      {!info.held_by_struggle && info.ceiling_reached && (
        <span className="text-[10px] font-bold text-[#7D520A]">
          已达当前年龄自动晋级上限（{info.age_ceiling}），家长仍可手动调整
        </span>
      )}
    </div>
  );
}
