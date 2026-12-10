import { RefreshCcw, UsersRound } from "lucide-react";
import { type ReactElement, useCallback, useEffect, useState } from "react";
import { apiClient } from "../services/apiClient";
import { useAuth } from "../services/authContext";
import type { AdminUsersResponse } from "../types/api";
import { AdminUserRow } from "./admin/AdminUserRow";
import { InlineRetryCard } from "./InlineRetryCard";

function formatUsd(value: number): string {
  return `$${value.toFixed(4)}`;
}

export function AdminUserGovernancePanel(): ReactElement {
  const { user } = useAuth();
  const [data, setData] = useState<AdminUsersResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await apiClient.listAdminUsers();
      setData(res);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "管理员用户列表加载失败");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <section className="flex flex-col gap-4 rounded-3xl border-2 border-[#2B241E]/20 bg-[#FFFDF8] p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <UsersRound className="h-5 w-5 text-[#D89216]" />
          <h2 className="text-lg font-extrabold text-[#2B241E]">全员账号与 AI 配额治理台</h2>
          <span className="rounded-full bg-[#FCE8B2] px-2.5 py-0.5 text-xs font-bold text-[#7D520A]">
            仅管理员可见
          </span>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          className="inline-flex items-center gap-1 rounded-xl border border-[#2B241E]/25 bg-[#FAF6EE] px-3 py-1.5 text-xs font-bold disabled:opacity-50"
        >
          <RefreshCcw className="h-3.5 w-3.5" /> 刷新用量
        </button>
      </div>

      {error ? (
        <InlineRetryCard message={error} onRetry={() => void load()} retryLabel="重新读取全员用量" />
      ) : !data ? (
        <p className="py-6 text-center text-sm font-bold text-[#68594B]">正在汇总全员今日 AI 用量...</p>
      ) : (
        <>
          <p className="text-sm font-bold text-[#68594B]">{data.summary.usage_date} 全员今日用量</p>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="rounded-2xl bg-[#FAF6EE] px-3 py-2">
              <p className="text-xs font-bold text-[#68594B]">注册 / 启用账号</p>
              <p className="text-lg font-extrabold text-[#2B241E]">
                {data.summary.total_users} / {data.summary.active_users}
              </p>
            </div>
            <div className="rounded-2xl bg-[#FAF6EE] px-3 py-2">
              <p className="text-xs font-bold text-[#68594B]">今日 AI 调用</p>
              <p className="text-lg font-extrabold text-[#2B241E]">{data.summary.total_ai_calls}</p>
            </div>
            <div className="rounded-2xl bg-[#FAF6EE] px-3 py-2">
              <p className="text-xs font-bold text-[#68594B]">今日生图 / TTS / STT</p>
              <p className="text-lg font-extrabold text-[#2B241E]">
                {data.summary.total_image_calls} / {data.summary.total_tts_calls} /{" "}
                {data.summary.total_stt_calls}
              </p>
            </div>
            <div className="rounded-2xl bg-[#FAF6EE] px-3 py-2">
              <p className="text-xs font-bold text-[#68594B]">今日预计花费</p>
              <p className="text-lg font-extrabold text-[#2B241E]">
                {formatUsd(data.summary.total_estimated_cost_usd)}
              </p>
            </div>
          </div>

          <p className="text-xs font-semibold text-[#68594B]">
            系统默认配额：{formatUsd(data.default_quota.daily_budget_usd)} /{" "}
            {data.default_quota.daily_ai_call_limit} 次调用 / {data.default_quota.daily_image_limit} 张图。
            覆盖配额按用户实时生效。
          </p>

          <ul className="flex flex-col gap-2">
            {data.users.map((item) => (
              <AdminUserRow
                key={item.id}
                user={item}
                isSelf={user?.id === item.id}
                defaultQuota={data.default_quota}
                onChanged={() => void load()}
              />
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
