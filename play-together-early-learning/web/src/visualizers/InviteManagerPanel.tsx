import { type FormEvent, type ReactElement, useCallback, useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { apiClient } from "../services/apiClient";
import type { CreateInviteReq, InviteCode } from "../types/api";

interface Props {
  onChanged?: () => void;
}

export function InviteManagerPanel({ onChanged }: Props): ReactElement {
  const [invites, setInvites] = useState<InviteCode[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionError, setActionError] = useState("");
  const [code, setCode] = useState("");
  const [note, setNote] = useState("");
  const [maxUses, setMaxUses] = useState("1");
  const [expiresInDays, setExpiresInDays] = useState("30");
  const [submitting, setSubmitting] = useState(false);

  const reload = useCallback(async () => {
    try {
      const res = await apiClient.listInvites();
      setInvites(res.invites);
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
    setSubmitting(true);
    setActionError("");
    try {
      const req: CreateInviteReq = {
        max_uses: Number(maxUses),
        expires_in_days: expiresInDays.trim() === "" ? null : Number(expiresInDays),
      };
      if (code.trim()) req.code = code.trim();
      if (note.trim()) req.note = note.trim();
      const res = await apiClient.createInvite(req);
      setInvites((prev) => [...prev, res.invite]);
      setCode("");
      setNote("");
      setMaxUses("1");
      setExpiresInDays("30");
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : "创建邀请码失败");
    } finally {
      setSubmitting(false);
    }
  };

  const handleRevoke = async (inviteId: string) => {
    try {
      await apiClient.revokeInvite(inviteId);
      await reload();
      if (onChanged) onChanged();
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : "作废邀请码失败");
    }
  };

  return (
    <section className="rounded-3xl border-2 border-[#2B241E]/20 bg-[#FFFDF8] p-6">
      <h2 className="text-lg font-extrabold text-[#2B241E]">邀请码管理</h2>
      <p className="mt-1 text-xs font-semibold text-[#68594B]">
        管理员可创建邀请码；注册账号时需提供有效邀请码。
      </p>

      {actionError && (
        <p className="mt-3 rounded-2xl border-2 border-[#D96B43] bg-[#FFF5EE] p-3 text-sm font-bold text-[#D96B43]">
          {actionError}
        </p>
      )}

      <form onSubmit={(e) => void handleCreate(e)} className="mt-4 flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-sm font-bold text-[#2B241E]">
          自定义 code（选填）
          <input
            type="text"
            aria-label="自定义邀请码"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            className="rounded-xl border-2 border-[#2B241E]/20 bg-[#FAF5EB] px-3 py-2"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm font-bold text-[#2B241E]">
          备注
          <input
            type="text"
            aria-label="邀请码备注"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="rounded-xl border-2 border-[#2B241E]/20 bg-[#FAF5EB] px-3 py-2"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm font-bold text-[#2B241E]">
          max_uses
          <input
            type="number"
            min={1}
            max={100}
            aria-label="最大使用次数"
            value={maxUses}
            onChange={(e) => setMaxUses(e.target.value)}
            className="w-20 rounded-xl border-2 border-[#2B241E]/20 bg-[#FAF5EB] px-2 py-2"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm font-bold text-[#2B241E]">
          expires_in_days（空=不过期）
          <input
            type="number"
            min={1}
            max={365}
            aria-label="有效天数"
            value={expiresInDays}
            onChange={(e) => setExpiresInDays(e.target.value)}
            className="w-24 rounded-xl border-2 border-[#2B241E]/20 bg-[#FAF5EB] px-2 py-2"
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
              暂无邀请码。
            </li>
          )}
          {invites.map((inv) => (
            <li
              key={inv.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#2B241E]/15 bg-[#FAF6EE] p-3 text-sm font-bold text-[#2B241E]"
            >
              <span>
                {inv.code} · 备注：{inv.note || "—"} · 剩余 {inv.max_uses - inv.used_count}/
                {inv.max_uses} · {inv.revoked_at ? "已作废" : "有效"}
              </span>
              <button
                type="button"
                onClick={() => void handleRevoke(inv.id)}
                className="inline-flex items-center gap-1 rounded-lg border border-[#D96B43]/40 bg-[#FFF5EE] px-2 py-1 text-xs font-bold text-[#D96B43]"
              >
                <Trash2 className="h-3.5 w-3.5" /> 作废
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
