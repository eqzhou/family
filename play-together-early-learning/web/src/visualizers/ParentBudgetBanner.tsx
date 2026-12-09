import { KeyRound } from "lucide-react";
import type { ReactElement } from "react";
import type { BudgetSummary } from "../types/api";

interface Props {
  budget: BudgetSummary;
}

export function ParentBudgetBanner({ budget }: Props): ReactElement {
  return (
    <section className="rounded-3xl border-2 border-[#2B241E]/20 bg-[#FFFDF8] p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <KeyRound className="h-5 w-5 text-[#D96B43]" />
          <h2 className="text-lg font-extrabold">OpenAI 四槽位服务状态</h2>
          <span
            className={`rounded-full px-3 py-0.5 text-xs font-bold ${
              budget.ai_live ? "bg-[#E6F5EC] text-[#388660]" : "bg-[#F3EAD8] text-[#68594B]"
            }`}
          >
            {budget.ai_live ? "AI 实时引擎在线" : "离线确定性引擎运行中（配置 .env 即激活 AI）"}
          </span>
        </div>
        <div className="text-sm font-bold text-[#2B241E]">
          今日调用 {budget.call_count} 次 · 约 ${budget.total_cost_usd.toFixed(4)}
          {budget.budget_limit_usd > 0
            ? ` / 上限 $${budget.budget_limit_usd.toFixed(2)}`
            : "（已解除上限限制）"}
        </div>
      </div>
      {budget.configured_slots.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {budget.configured_slots.map((sl) => (
            <span
              key={sl.slot_label}
              className={`rounded-lg border px-3 py-1 text-xs font-semibold ${
                sl.active
                  ? "border-[#388660] bg-[#F4FBF7] text-[#2B241E]"
                  : "border-[#2B241E]/15 bg-[#FAF6EE] text-[#68594B]"
              }`}
            >
              {sl.slot_label}: {sl.masked_key}
            </span>
          ))}
        </div>
      )}
    </section>
  );
}
