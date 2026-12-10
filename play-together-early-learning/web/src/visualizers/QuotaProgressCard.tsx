import { type ReactElement } from "react";
import type { UserDailyQuota } from "../types/api";

interface Props {
  quota: UserDailyQuota;
}

interface ProgressRowProps {
  label: string;
  used: number;
  total: number;
}

function ProgressRow({ label, used, total }: ProgressRowProps): ReactElement {
  const unlimited = total <= 0;
  const pct = unlimited ? 0 : Math.min(100, Math.round((used / total) * 100));
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between text-sm font-bold text-[#2B241E]">
        <span>{label}</span>
        <span>{unlimited ? `已用 ${used} 次（不限）` : `${used} / ${total}`}</span>
      </div>
      <div className="h-3 rounded-full bg-[#FAF5EB]">
        <div
          className={`h-3 rounded-full transition-all ${pct >= 100 ? "bg-[#D96B43]" : "bg-[#388660]"}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

export function QuotaProgressCard({ quota }: Props): ReactElement {
  const budgetText =
    quota.budget_limit_usd > 0
      ? `已估费用 $${quota.estimated_cost_usd.toFixed(3)} / 上限 $${quota.budget_limit_usd.toFixed(2)}`
      : `已估费用 $${quota.estimated_cost_usd.toFixed(3)}（预算不限）`;

  return (
    <section className="rounded-3xl border-2 border-[#2B241E]/20 bg-[#FFFDF8] p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-extrabold text-[#2B241E]">个人当日 AI 用量</h2>
        <span className="rounded-full bg-[#FEF6E0] px-3 py-0.5 text-xs font-bold text-[#7D520A]">
          今日 {quota.usage_date}
        </span>
      </div>
      <div className="mt-4 flex flex-col gap-3">
        <ProgressRow label="AI 调用" used={quota.ai_calls} total={quota.ai_call_limit} />
        <ProgressRow label="AI 生图" used={quota.image_calls} total={quota.image_limit} />
      </div>
      <p className="mt-4 text-xs text-[#68594B]">
        今日 TTS {quota.tts_calls} 次 · STT {quota.stt_calls} 次 · {budgetText}
      </p>
    </section>
  );
}
