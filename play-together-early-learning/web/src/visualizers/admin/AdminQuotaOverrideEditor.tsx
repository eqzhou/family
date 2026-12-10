import { type ReactElement, useEffect, useState } from "react";
import type { QuotaOverrideReq, UserQuotaPolicy } from "../../types/api";

interface Props {
  defaultQuota: UserQuotaPolicy;
  override: UserQuotaPolicy | null;
  saving: boolean;
  onSubmit: (req: QuotaOverrideReq) => void;
  onReset: () => void;
}

interface Draft {
  budget: string;
  aiCalls: string;
  imageCalls: string;
}

function draftFrom(policy: UserQuotaPolicy): Draft {
  return {
    budget: String(policy.daily_budget_usd),
    aiCalls: String(policy.daily_ai_call_limit),
    imageCalls: String(policy.daily_image_limit),
  };
}

export function AdminQuotaOverrideEditor({
  defaultQuota,
  override,
  saving,
  onSubmit,
  onReset,
}: Props): ReactElement {
  const [draft, setDraft] = useState<Draft>(() => draftFrom(override ?? defaultQuota));
  const [error, setError] = useState("");

  useEffect(() => {
    setDraft(draftFrom(override ?? defaultQuota));
    setError("");
  }, [override, defaultQuota]);

  const handleSave = () => {
    if (!draft.budget.trim() || !draft.aiCalls.trim() || !draft.imageCalls.trim()) {
      setError("请填写全部三个配额数值；0 表示该维度不限额");
      return;
    }
    const budget = Number(draft.budget);
    const aiCalls = Number(draft.aiCalls);
    const imageCalls = Number(draft.imageCalls);
    if (!Number.isFinite(budget) || budget < 0 || budget > 1000) {
      setError("每日预算需为 0–1000 之间的数字（0 表示不限额）");
      return;
    }
    if (!Number.isInteger(aiCalls) || aiCalls < 0 || aiCalls > 100000) {
      setError("每日 AI 调用上限需为 0–100000 的整数");
      return;
    }
    if (!Number.isInteger(imageCalls) || imageCalls < 0 || imageCalls > 10000) {
      setError("每日生图上限需为 0–10000 的整数");
      return;
    }
    setError("");
    onSubmit({
      daily_budget_usd: budget,
      daily_ai_call_limit: aiCalls,
      daily_image_limit: imageCalls,
      reset_to_default: false,
    });
  };

  return (
    <div className="flex flex-col gap-2.5 rounded-2xl border border-[#2B241E]/15 bg-[#FAF6EE] p-3.5">
      <p className="text-xs font-bold text-[#68594B]">
        单户每日 AI 配额覆盖（0 表示该维度不限额）；系统默认：
        {defaultQuota.daily_budget_usd} USD / {defaultQuota.daily_ai_call_limit} 次调用 /{" "}
        {defaultQuota.daily_image_limit} 张图
      </p>
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-1 text-xs font-bold text-[#2B241E]">
          每日预算 USD
          <input
            type="number"
            min={0}
            max={1000}
            step="0.1"
            value={draft.budget}
            onChange={(e) => setDraft((d) => ({ ...d, budget: e.target.value }))}
            className="w-28 rounded-lg border border-[#2B241E]/25 bg-white px-2 py-1 text-sm font-semibold"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs font-bold text-[#2B241E]">
          AI 调用上限
          <input
            type="number"
            min={0}
            max={100000}
            value={draft.aiCalls}
            onChange={(e) => setDraft((d) => ({ ...d, aiCalls: e.target.value }))}
            className="w-28 rounded-lg border border-[#2B241E]/25 bg-white px-2 py-1 text-sm font-semibold"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs font-bold text-[#2B241E]">
          图生上限
          <input
            type="number"
            min={0}
            max={10000}
            value={draft.imageCalls}
            onChange={(e) => setDraft((d) => ({ ...d, imageCalls: e.target.value }))}
            className="w-24 rounded-lg border border-[#2B241E]/25 bg-white px-2 py-1 text-sm font-semibold"
          />
        </label>
        <button
          type="button"
          disabled={saving}
          onClick={handleSave}
          className="rounded-lg border-2 border-[#2B241E] bg-[#F6D58E] px-3 py-1.5 text-xs font-extrabold disabled:opacity-50"
        >
          {saving ? "保存中..." : "保存覆盖"}
        </button>
        <button
          type="button"
          disabled={saving || !override}
          onClick={onReset}
          className="rounded-lg border border-[#D96B43]/40 bg-white px-3 py-1.5 text-xs font-bold text-[#D96B43] disabled:opacity-40"
        >
          恢复系统默认
        </button>
      </div>
      {error && <p className="text-xs font-bold text-[#D96B43]">{error}</p>}
    </div>
  );
}
