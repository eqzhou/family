import { type FormEvent, type ReactElement, useCallback, useEffect, useRef, useState } from "react";
import { Copy, Link2, Plus, Trash2 } from "lucide-react";
import { apiClient } from "../services/apiClient";
import { buildInviteUrl } from "../services/inviteLink";
import type { CreateInviteReq, InviteCode } from "../types/api";

interface Props {
  onChanged?: () => void;
}

function getInviteStatusLabel(inv: InviteCode): string {
  if (inv.revoked_at) return "已作废";
  if (inv.used_count >= inv.max_uses) return "已用完";
  if (inv.expires_at && Date.parse(inv.expires_at) <= Date.now()) return "已过期";
  return "有效";
}

function formatInviteExpiry(iso: string | null): string {
  if (!iso) return "永不过期";
  const parsed = Date.parse(iso);
  if (!Number.isFinite(parsed)) return iso;
  return `${new Date(parsed).toLocaleString("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  })} 过期`;
}

export function InviteManagerPanel({ onChanged }: Props): ReactElement {
  const [invites, setInvites] = useState<InviteCode[]>([]);
  const [envInviteConfigured, setEnvInviteConfigured] = useState(false);
  const [loading, setLoading] = useState(true);
  const [actionError, setActionError] = useState("");
  const [code, setCode] = useState("");
  const [note, setNote] = useState("");
  const [maxUses, setMaxUses] = useState("1");
  const [expiresInDays, setExpiresInDays] = useState("30");
  const [submitting, setSubmitting] = useState(false);
  const [copiedKey, setCopiedKey] = useState("");
  const [confirmRevokeId, setConfirmRevokeId] = useState("");
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  const copyText = async (key: string, text: string): Promise<void> => {
    setActionError("");
    try {
      if (!navigator.clipboard) throw new Error("当前浏览器不支持自动复制");
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopiedKey(""), 2200);
    } catch (err: unknown) {
      setActionError(
        err instanceof Error
          ? `${err.message}，请手动长按复制：${text}`
          : `复制失败，请手动复制：${text}`,
      );
    }
  };

  const reload = useCallback(async () => {
    try {
      const res = await apiClient.listInvites();
      setInvites(res.invites);
      setEnvInviteConfigured(res.env_invite_configured);
      setActionError("");
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : "邀请码列表加载失败");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const parsedMaxUses = Number(maxUses);
    if (!Number.isInteger(parsedMaxUses) || parsedMaxUses < 1 || parsedMaxUses > 100) {
      setActionError("最大使用次数须为 1–100 的整数");
      return;
    }
    const parsedDays = expiresInDays.trim() === "" ? null : Number(expiresInDays);
    if (
      parsedDays !== null &&
      (!Number.isInteger(parsedDays) || parsedDays < 1 || parsedDays > 365)
    ) {
      setActionError("有效天数须为 1–365 的整数，或留空表示不过期");
      return;
    }
    setSubmitting(true);
    setActionError("");
    try {
      const req: CreateInviteReq = {
        max_uses: parsedMaxUses,
        expires_in_days: parsedDays,
      };
      if (code.trim()) req.code = code.trim();
      if (note.trim()) req.note = note.trim();
      const res = await apiClient.createInvite(req);
      setInvites((prev) => [res.invite, ...prev]);
      setCode("");
      setNote("");
      setMaxUses("1");
      setExpiresInDays("30");
      onChanged?.();
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : "创建邀请码失败");
    } finally {
      setSubmitting(false);
    }
  };

  const handleRevoke = async (inviteId: string) => {
    if (confirmRevokeId !== inviteId) {
      setConfirmRevokeId(inviteId);
      return;
    }
    setActionError("");
    try {
      await apiClient.revokeInvite(inviteId);
      setConfirmRevokeId("");
      await reload();
      onChanged?.();
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : "作废邀请码失败");
    }
  };

  return (
    <section className="rounded-3xl border-2 border-[#2B241E]/20 bg-[#FFFDF8] p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-extrabold text-[#2B241E]">邀请码管理</h2>
        <span
          className={`rounded-full px-3 py-0.5 text-xs font-bold ${
            envInviteConfigured ? "bg-[#E6F5EC] text-[#388660]" : "bg-[#F3EAD8] text-[#68594B]"
          }`}
        >
          {envInviteConfigured ? "环境变量静态邀请码已启用" : "仅使用动态签发邀请码"}
        </span>
      </div>
      <p className="mt-1 text-xs font-semibold text-[#68594B]">
        管理员可签发邀请码给亲友注册独立账号，各账号数据完全隔离。
      </p>

      {actionError && (
        <p className="mt-3 rounded-2xl border-2 border-[#D96B43] bg-[#FFF5EE] p-3 text-sm font-bold text-[#D96B43]">
          {actionError}
        </p>
      )}

      <form onSubmit={(e) => void handleCreate(e)} className="mt-4 flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-sm font-bold text-[#2B241E]">
          自定义邀请码（选填）
          <input
            type="text"
            maxLength={32}
            aria-label="自定义邀请码"
            placeholder="留空自动生成"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            className="rounded-xl border-2 border-[#2B241E]/20 bg-[#FAF5EB] px-3 py-2"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm font-bold text-[#2B241E]">
          备注
          <input
            type="text"
            maxLength={100}
            aria-label="邀请码备注"
            placeholder="如：发给表姐一家"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="rounded-xl border-2 border-[#2B241E]/20 bg-[#FAF5EB] px-3 py-2"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm font-bold text-[#2B241E]">
          最大使用次数
          <input
            type="number"
            min={1}
            max={100}
            aria-label="最大使用次数"
            value={maxUses}
            onChange={(e) => setMaxUses(e.target.value)}
            className="w-24 rounded-xl border-2 border-[#2B241E]/20 bg-[#FAF5EB] px-2 py-2"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm font-bold text-[#2B241E]">
          有效天数（空=不过期）
          <input
            type="number"
            min={1}
            max={365}
            aria-label="有效天数"
            value={expiresInDays}
            onChange={(e) => setExpiresInDays(e.target.value)}
            className="w-28 rounded-xl border-2 border-[#2B241E]/20 bg-[#FAF5EB] px-2 py-2"
          />
        </label>
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#F6D58E] px-4 py-2 text-sm font-extrabold text-[#2B241E] disabled:opacity-50"
        >
          <Plus className="h-4 w-4" /> 创建
        </button>
      </form>

      {loading ? (
        <p className="mt-4 text-sm font-bold text-[#68594B]">正在加载邀请码...</p>
      ) : (
        <ul className="mt-4 flex flex-col gap-2">
          {invites.length === 0 && (
            <li className="rounded-2xl bg-[#FAF6EE] p-4 text-sm text-[#68594B]">
              暂无动态签发邀请码。
            </li>
          )}
          {invites.map((inv) => {
            const remaining = Math.max(0, inv.max_uses - inv.used_count);
            const statusLabel = getInviteStatusLabel(inv);
            return (
              <li
                key={inv.id}
                className="flex flex-col gap-2 rounded-2xl border border-[#2B241E]/15 bg-[#FAF6EE] p-3 text-sm font-bold text-[#2B241E]"
              >
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="rounded-lg bg-white px-2 py-0.5 font-mono text-sm font-extrabold tracking-wide">
                    {inv.code}
                  </span>
                  <span className="text-xs font-semibold text-[#68594B]">
                    备注：{inv.note || "—"} · 剩余 {remaining}/{inv.max_uses} · {statusLabel}
                  </span>
                  <span className="text-xs font-semibold text-[#68594B]">
                    {formatInviteExpiry(inv.expires_at)}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void copyText(`code-${inv.id}`, inv.code)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#2B241E]/25 bg-white px-2 py-1 text-xs font-bold hover:bg-[#FFF9EB]"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    {copiedKey === `code-${inv.id}` ? "邀请码已复制" : "复制邀请码"}
                  </button>
                  <button
                    type="button"
                    disabled={statusLabel !== "有效"}
                    onClick={() =>
                      void copyText(
                        `link-${inv.id}`,
                        buildInviteUrl(window.location.origin, inv.code),
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-[#2B241E]/25 bg-white px-2 py-1 text-xs font-bold hover:bg-[#FFF9EB] disabled:opacity-40"
                  >
                    <Link2 className="h-3.5 w-3.5" />
                    {copiedKey === `link-${inv.id}` ? "邀请链接已复制" : "复制邀请链接"}
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(inv.revoked_at)}
                    onClick={() => void handleRevoke(inv.id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#D96B43]/40 bg-[#FFF5EE] px-2 py-1 text-xs font-bold text-[#D96B43] disabled:opacity-40"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {inv.revoked_at
                      ? "已作废"
                      : confirmRevokeId === inv.id
                        ? "再次点击确认作废"
                        : "作废"}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
