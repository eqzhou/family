import { Power, RefreshCcw, ShieldAlert, SlidersHorizontal } from "lucide-react";
import { type FormEvent, type ReactElement, useState } from "react";
import { apiClient } from "../../services/apiClient";
import type { AdminUserSummary, UserQuotaPolicy } from "../../types/api";
import { AdminQuotaOverrideEditor } from "./AdminQuotaOverrideEditor";
import { AdminPasswordResetDialog } from "./AdminPasswordResetDialog";

interface Props {
  user: AdminUserSummary;
  isSelf: boolean;
  defaultQuota: UserQuotaPolicy;
  onChanged: () => void;
}

function formatDateTime(iso: string | null): string {
  if (!iso) return "从未登录";
  const parsed = Date.parse(iso);
  if (!Number.isFinite(parsed)) return "从未登录";
  return new Date(parsed).toLocaleString("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatUsd(value: number): string {
  return `$${value.toFixed(4)}`;
}

export function AdminUserRow({ user, isSelf, defaultQuota, onChanged }: Props): ReactElement {
  const [confirmToggle, setConfirmToggle] = useState(false);
  const [toggleBusy, setToggleBusy] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetPassword, setResetPassword] = useState("");
  const [resetBusy, setResetBusy] = useState(false);
  const [quotaOpen, setQuotaOpen] = useState(false);
  const [quotaBusy, setQuotaBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const handleToggleStatus = async () => {
    if (toggleBusy) return;
    if (!confirmToggle) {
      setConfirmToggle(true);
      return;
    }
    setToggleBusy(true);
    setError("");
    setMessage("");
    try {
      await apiClient.setAdminUserStatus(user.id, !user.is_active);
      setConfirmToggle(false);
      setMessage(user.is_active ? "已禁用该账号并强制下线其全部设备" : "已重新启用该账号");
      onChanged();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "账号状态修改失败");
    } finally {
      setToggleBusy(false);
    }
  };

  const handleResetPassword = async (e: FormEvent) => {
    e.preventDefault();
    if (resetBusy) return;
    if (resetPassword.length < 8 || resetPassword.length > 128) {
      setError("新密码长度需为 8–128 位");
      return;
    }
    if (!resetPassword.trim()) {
      setError("新密码不能全部为空格");
      return;
    }
    setResetBusy(true);
    setError("");
    try {
      const res = await apiClient.resetAdminUserPassword(user.id, resetPassword, isSelf ? user.id : undefined);
      setResetPassword("");
      setResetOpen(false);
      setMessage(`已重置密码并强制下线该用户 ${res.revoked_sessions} 台设备`);
      onChanged();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "重置密码失败");
    } finally {
      setResetBusy(false);
    }
  };

  const handleQuotaSubmit = async (req: Parameters<typeof apiClient.setAdminUserQuota>[1]) => {
    setQuotaBusy(true);
    setError("");
    setMessage("");
    try {
      await apiClient.setAdminUserQuota(user.id, req);
      setMessage("已保存该用户的每日 AI 配额覆盖");
      onChanged();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "配额覆盖保存失败");
    } finally {
      setQuotaBusy(false);
    }
  };

  const handleQuotaReset = async () => {
    setQuotaBusy(true);
    setError("");
    setMessage("");
    try {
      await apiClient.setAdminUserQuota(user.id, { reset_to_default: true });
      setMessage("已恢复该用户的系统默认配额");
      onChanged();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "恢复默认配额失败");
    } finally {
      setQuotaBusy(false);
    }
  };

  const quota = user.today_quota;

  return (
    <li className="flex flex-col gap-2.5 rounded-2xl border border-[#2B241E]/15 bg-[#FAF6EE] p-3.5 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-1.5 font-extrabold text-[#2B241E]">
            {user.display_name}
            <span className="text-xs font-bold text-[#68594B]">@{user.username}</span>
            <span className="rounded-full bg-[#F3EAD8] px-2 py-0.5 text-[11px] font-bold text-[#68594B]">
              {user.role === "admin" ? "管理员" : "成员"}
            </span>
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                user.is_active ? "bg-[#DDF2E5] text-[#225C3E]" : "bg-[#FBE3DA] text-[#B84A24]"
              }`}
            >
              {user.is_active ? "启用中" : "已禁用"}
            </span>
            {user.quota_override && (
              <span className="rounded-full bg-[#FCE8B2] px-2 py-0.5 text-[11px] font-bold text-[#7D520A]">
                已覆盖配额
              </span>
            )}
            {isSelf && (
              <span className="rounded-full bg-[#D8E9FA] px-2 py-0.5 text-[11px] font-bold text-[#1D4E7A]">
                当前管理员
              </span>
            )}
          </p>
          <p className="mt-0.5 text-xs font-semibold text-[#68594B]">
            最近登录 {formatDateTime(user.last_login_at)} · 今日调用 {quota.ai_calls} 次 · 生图{" "}
            {quota.image_calls} 张 · 预计花费 {formatUsd(quota.estimated_cost_usd)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={toggleBusy || (isSelf && user.is_active)}
            onClick={() => void handleToggleStatus()}
            title={isSelf && user.is_active ? "不能禁用当前登录的管理员账号" : undefined}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-bold disabled:opacity-40 ${
              user.is_active
                ? "border-[#D96B43]/40 bg-[#FFF5EE] text-[#D96B43]"
                : "border-[#388660]/40 bg-[#E6F5EC] text-[#2E6B4E]"
            }`}
          >
            <Power className="h-3.5 w-3.5" />
            {toggleBusy
              ? "处理中..."
              : user.is_active
                ? confirmToggle
                  ? "确认禁用并强制下线"
                  : "禁用账号"
                : confirmToggle ? "确认启用账号" : "启用账号"}
          </button>
          <button
            type="button"
            onClick={() => {
              setResetOpen((v) => !v);
              setResetPassword("");
              setError("");
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-[#2B241E]/25 bg-white px-2.5 py-1 text-xs font-bold"
          >
            <ShieldAlert className="h-3.5 w-3.5" /> 重置密码
          </button>
          <button
            type="button"
            onClick={() => {
              setQuotaOpen((v) => !v);
              setError("");
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-[#2B241E]/25 bg-white px-2.5 py-1 text-xs font-bold"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" /> 配额覆盖
          </button>
        </div>
      </div>

      {resetOpen && (
        <AdminPasswordResetDialog name={user.display_name} isSelf={isSelf} password={resetPassword}
          busy={resetBusy} error={error} onChange={setResetPassword} onSubmit={(event) => void handleResetPassword(event)}
          onClose={() => { setResetOpen(false); setResetPassword(""); }} />
      )}

      {quotaOpen && (
        <AdminQuotaOverrideEditor
          defaultQuota={defaultQuota}
          override={user.quota_override}
          saving={quotaBusy}
          onSubmit={(req) => void handleQuotaSubmit(req)}
          onReset={() => void handleQuotaReset()}
        />
      )}

      {error && <p className="text-xs font-bold text-[#D96B43]">{error}</p>}
      {message && (
        <p className="inline-flex items-center gap-1 text-xs font-bold text-[#2E6B4E]">
          <RefreshCcw className="h-3 w-3" /> {message}
        </p>
      )}
    </li>
  );
}
