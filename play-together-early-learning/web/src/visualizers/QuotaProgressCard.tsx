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
  const pct = total > 0 ? Math.min(100, Math.round((used / total) * 100)) : 0;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between text-sm font-bold text-[#2B241E]">
        <span>{label}</span>
        <span>
          {used} / {total}
        </span>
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
  return (
    <section className="rounded-3xl border-2 border-[#2B241E]/20 bg-[#FFFDF8] p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-extrabold text-[#2B241E]">个人当日 AI 用量</h2>
        <span className="rounded-full bg-[#FEF6E0] px-3 py-0.5 text-xs font-bold text-[#7D520A]">
          今日 {quota.usage_date}
        </span>
      </div>
      <p className="mt-1 text-xs font-semibold text-[#68594B]">
        user_id: {quota.user_id}
      </p>
      <div className="mt-4 flex flex-col gap-3">
        <ProgressRow label="AI 调用" used={quota.ai_calls} total={quota.ai_call_limit} />
        <ProgressRow label="AI 生图" used={quota.image_calls} total={quota.image_limit} />
      </div>
      <p className="mt-4 text-xs text-[#68594B]">
        今日 TTS {quota.tts_calls} 次 · STT {quota.stt_calls} 次 · 预算上限 ${quota.budget_limit_usd}
      </p>
    </section>
  );
}
