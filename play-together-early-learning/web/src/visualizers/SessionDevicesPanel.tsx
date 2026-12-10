import { Laptop, RefreshCcw } from "lucide-react";
import { type ReactElement, useCallback, useEffect, useState } from "react";
import { apiClient } from "../services/apiClient";
import type { UserSessionInfo } from "../types/api";
import { AccountMessage } from "./AccountMessage";

function formatDeviceTime(iso: string): string {
  const parsed = Date.parse(iso);
  if (!Number.isFinite(parsed)) return "--";
  return new Date(parsed).toLocaleString("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function summarizeUserAgent(userAgent: string): string {
  const ua = userAgent.trim();
  if (!ua) return "未知设备";
  const browser = ua.includes("Edg/")
    ? "Edge"
    : ua.includes("Chrome/")
      ? "Chrome"
      : ua.includes("Firefox/")
        ? "Firefox"
        : ua.includes("Safari/")
          ? "Safari"
          : "浏览器";
  const os = ua.includes("iPad")
    ? "iPad"
    : ua.includes("iPhone")
      ? "iPhone"
      : ua.includes("Android")
        ? "Android"
        : ua.includes("Mac OS X")
          ? "macOS"
          : ua.includes("Windows")
            ? "Windows"
            : "未知系统";
  return `${browser} · ${os}`;
}

export function SessionDevicesPanel({ refreshKey = 0 }: { refreshKey?: number }): ReactElement {
  const [sessions, setSessions] = useState<UserSessionInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [revokingId, setRevokingId] = useState("");
  const [confirmRevokeId, setConfirmRevokeId] = useState("");
  const [revokeOthersBusy, setRevokeOthersBusy] = useState(false);
  const [confirmRevokeOthers, setConfirmRevokeOthers] = useState(false);

  const loadSessions = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await apiClient.listSessions();
      setSessions(res.sessions);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "登录设备列表加载失败");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSessions();
  }, [loadSessions, refreshKey]);

  const handleRevoke = async (session: UserSessionInfo) => {
    if (revokingId) return;
    if (!session.is_current && confirmRevokeId !== session.id) {
      setConfirmRevokeId(session.id);
      return;
    }
    setRevokingId(session.id);
    setError("");
    setMessage("");
    try {
      const res = await apiClient.revokeSession(session.id);
      setConfirmRevokeId("");
      if (res.was_current) {
        // authApi synchronously clears the session context and user caches.
        return;
      }
      setMessage("已下线该设备");
      await loadSessions();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "下线设备失败");
    } finally {
      setRevokingId("");
    }
  };

  const handleRevokeOthers = async () => {
    if (revokeOthersBusy) return;
    if (!confirmRevokeOthers) {
      setConfirmRevokeOthers(true);
      return;
    }
    setRevokeOthersBusy(true);
    setError("");
    setMessage("");
    try {
      const res = await apiClient.revokeOtherSessions();
      setConfirmRevokeOthers(false);
      setMessage(`已一键下线其他 ${res.revoked_count} 台设备，当前设备保持登录`);
      await loadSessions();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "一键下线其他设备失败");
    } finally {
      setRevokeOthersBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-3 border-t border-[#2B241E]/10 pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1.5 text-sm font-extrabold text-[#2B241E]">
          <Laptop className="h-4 w-4 text-[#2F72B0]" /> 活跃登录设备
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void loadSessions()}
            disabled={loading}
            className="inline-flex items-center gap-1 rounded-xl border border-[#2B241E]/25 bg-[#FAF6EE] px-3 py-1.5 text-xs font-bold disabled:opacity-50"
          >
            <RefreshCcw className="h-3.5 w-3.5" /> 刷新
          </button>
          <button
            type="button"
            onClick={() => void handleRevokeOthers()}
            disabled={revokeOthersBusy || sessions.length <= 1}
            className="rounded-xl border border-[#D96B43]/40 bg-[#FFF5EE] px-3 py-1.5 text-xs font-bold text-[#D96B43] disabled:opacity-40"
          >
            {confirmRevokeOthers
              ? "再次点击确认下线其他全部设备"
              : revokeOthersBusy
                ? "正在下线..."
                : "一键下线其他全部设备"}
          </button>
        </div>
      </div>

      {message && <AccountMessage tone="ok">{message}</AccountMessage>}
      {error && <AccountMessage tone="error">{error}</AccountMessage>}

      {loading ? (
        <p className="text-sm font-bold text-[#68594B]">正在读取登录设备...</p>
      ) : sessions.length === 0 ? (
        <p className="rounded-2xl bg-[#FAF6EE] p-4 text-sm text-[#68594B]">暂无其他活跃设备。</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {sessions.map((session) => (
            <li
              key={session.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#2B241E]/15 bg-[#FAF6EE] p-3 text-sm"
            >
              <div className="flex min-w-0 flex-col gap-0.5">
                <span className="flex flex-wrap items-center gap-1.5 font-extrabold text-[#2B241E]">
                  {summarizeUserAgent(session.user_agent)}
                  {session.is_current && (
                    <span className="rounded-full bg-[#DDF2E5] px-2 py-0.5 text-[11px] font-bold text-[#225C3E]">
                      当前设备
                    </span>
                  )}
                </span>
                <details className="max-w-xl break-all text-xs text-[#68594B]"><summary>设备详情与有效期</summary>{session.user_agent || "未知 UA"}<br />有效至 {formatDeviceTime(session.expires_at)}</details>
                <span className="text-xs font-semibold text-[#68594B]">
                  IP {session.ip_address || "未知"} · 最近活跃 {formatDeviceTime(session.last_seen_at)} ·
                  登录于 {formatDeviceTime(session.created_at)}
                </span>
              </div>
              <button
                type="button"
                disabled={revokingId === session.id}
                onClick={() => void handleRevoke(session)}
                className="rounded-lg border border-[#D96B43]/40 bg-white px-2.5 py-1 text-xs font-bold text-[#D96B43] disabled:opacity-50"
              >
                {revokingId === session.id
                  ? "下线中..."
                  : session.is_current
                    ? "退出当前设备"
                    : confirmRevokeId === session.id
                      ? "确认下线"
                      : "下线该设备"}
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs font-semibold text-[#68594B]">
        修改密码会自动下线其他设备；如怀疑账号泄露，可先一键下线其他设备再更新密码。
      </p>
    </div>
  );
}
