import { KeyRound, Lock, Unlock } from "lucide-react";
import { type FormEvent, type ReactElement, useEffect, useState } from "react";
import { apiClient } from "../services/apiClient";
import { isValidParentPinInput } from "../services/vocabQuiz";
import type { ParentPinStatus } from "../types/api";
import { AccountMessage } from "./AccountMessage";

export function ParentPinSettingsCard({
  onPinStatusChanged,
}: {
  onPinStatusChanged?: (next: ParentPinStatus, verifiedPin?: string) => void;
} = {}): ReactElement {
  const [status, setStatus] = useState<ParentPinStatus | null>(null);
  const [currentPin, setCurrentPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [usePasswordReset, setUsePasswordReset] = useState(false);
  const [accountPassword, setAccountPassword] = useState("");
  const [lockPin, setLockPin] = useState("");
  const [saving, setSaving] = useState(false);
  const [lockBusy, setLockBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [errMsg, setErrMsg] = useState("");

  useEffect(() => {
    let cancelled = false;
    void apiClient
      .getParentPinStatus()
      .then((res) => {
        if (!cancelled) setStatus(res);
      })
      .catch(() => {
        if (!cancelled) setErrMsg("家长 PIN 状态读取失败，请稍后刷新");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSavePin = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setMsg("");
    setErrMsg("");
    if (!isValidParentPinInput(newPin)) {
      setErrMsg("新家长 PIN 码需为 4–8 位纯数字");
      return;
    }
    if (newPin.trim() !== confirmPin.trim()) {
      setErrMsg("两次输入的新 PIN 码不一致");
      return;
    }
    if (status?.is_custom_pin && !usePasswordReset && !currentPin.trim()) {
      setErrMsg("请输入当前家长 PIN 码（忘记 PIN 可勾选使用登录密码重置）");
      return;
    }
    if (status?.is_custom_pin && usePasswordReset && !accountPassword) {
      setErrMsg("请输入账号登录密码以重置家长 PIN");
      return;
    }

    setSaving(true);
    try {
      const updated = await apiClient.updateParentPin({
        newPin: newPin.trim(),
        currentPin: usePasswordReset ? "" : currentPin.trim(),
        accountPassword: usePasswordReset ? accountPassword : "",
      });
      setStatus(updated);
      onPinStatusChanged?.(updated, newPin.trim());
      setCurrentPin("");
      setNewPin("");
      setConfirmPin("");
      setAccountPassword("");
      setUsePasswordReset(false);
      setMsg("家长护眼与管理 PIN 码已保存生效");
    } catch (err: unknown) {
      setErrMsg(err instanceof Error ? err.message : "保存家长 PIN 失败");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleLock = async () => {
    if (!status || lockBusy) return;
    setMsg("");
    setErrMsg("");
    if (!lockPin.trim()) {
      setErrMsg("请先输入家长 PIN 码以切换门厅防误触锁");
      return;
    }
    setLockBusy(true);
    try {
      const next = await apiClient.toggleParentConsoleLock(
        !status.console_lock_enabled,
        lockPin.trim(),
      );
      setStatus(next);
      onPinStatusChanged?.(next, lockPin.trim());
      setLockPin("");
      setMsg(
        next.console_lock_enabled
          ? "已开启家长台防误触 PIN 门禁（从门厅进入档案台需验证 PIN）"
          : "已关闭家长台进入门禁",
      );
    } catch (err: unknown) {
      setErrMsg(err instanceof Error ? err.message : "切换门禁失败，请确认 PIN 码");
    } finally {
      setLockBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-4 rounded-2xl border border-[#2B241E]/15 bg-[#FAF6EE]/80 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-[#D96B43]" />
          <h3 className="text-base font-extrabold text-[#2B241E]">
            家长护眼解锁与防误触 PIN 码
          </h3>
        </div>
        {status && (
          <span
            className={`rounded-full px-3 py-0.5 text-xs font-extrabold ${
              status.is_custom_pin
                ? "bg-[#DDF2E5] text-[#225C3E]"
                : "bg-[#FCE8B2] text-[#7D520A]"
            }`}
          >
            {status.is_custom_pin ? "已设置专属数字 PIN" : "当前为初始默认 PIN（1234）"}
          </span>
        )}
      </div>

      <p className="text-xs font-semibold text-[#68594B]">
        用于孩子护眼休息锁屏加时解锁，也可开启门厅「学习档案与打印台」防误触门禁，防止宝贝误删档案或自兑心愿。
      </p>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <form onSubmit={(e) => void handleSavePin(e)} className="flex flex-col gap-2.5">
          <span className="text-xs font-extrabold text-[#2B241E]">
            {status?.is_custom_pin ? "修改家长数字 PIN（4–8 位数字）" : "设置专属家长 PIN（替换默认 1234）"}
          </span>
          {status?.is_custom_pin && !usePasswordReset && (
            <input
              type="password"
              inputMode="numeric"
              autoComplete="off"
              placeholder="当前家长 PIN"
              value={currentPin}
              onChange={(e) => setCurrentPin(e.target.value)}
              className="rounded-xl border border-[#2B241E]/25 bg-white px-3 py-2 text-sm font-semibold"
            />
          )}
          {status?.is_custom_pin && usePasswordReset && (
            <input
              type="password"
              autoComplete="current-password"
              placeholder="输入账号登录密码以重置 PIN"
              value={accountPassword}
              onChange={(e) => setAccountPassword(e.target.value)}
              className="rounded-xl border border-[#2B241E]/25 bg-white px-3 py-2 text-sm font-semibold"
            />
          )}
          <div className="grid grid-cols-2 gap-2">
            <input
              type="password"
              inputMode="numeric"
              autoComplete="off"
              placeholder="新 PIN（4–8位数字）"
              value={newPin}
              onChange={(e) => setNewPin(e.target.value)}
              className="rounded-xl border border-[#2B241E]/25 bg-white px-3 py-2 text-sm font-semibold"
            />
            <input
              type="password"
              inputMode="numeric"
              autoComplete="off"
              placeholder="确认新 PIN"
              value={confirmPin}
              onChange={(e) => setConfirmPin(e.target.value)}
              className="rounded-xl border border-[#2B241E]/25 bg-white px-3 py-2 text-sm font-semibold"
            />
          </div>
          {status?.is_custom_pin && (
            <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#68594B]">
              <input
                type="checkbox"
                checked={usePasswordReset}
                onChange={(e) => setUsePasswordReset(e.target.checked)}
              />
              忘记旧 PIN，用当前登录密码验证重置
            </label>
          )}
          <button
            type="submit"
            disabled={saving}
            className="w-fit rounded-xl border-2 border-[#2B241E] bg-[#F6D58E] px-4 py-1.5 text-xs font-extrabold text-[#2B241E] disabled:opacity-50"
          >
            {saving ? "保存中..." : "保存家长 PIN"}
          </button>
        </form>

        <div className="flex flex-col justify-between gap-2.5 rounded-2xl bg-white/85 p-3.5 ring-1 ring-[#2B241E]/10">
          <div>
            <p className="text-xs font-extrabold text-[#2B241E]">
              门厅进入「学习档案与打印台」防误触门禁
            </p>
            <p className="mt-1 text-xs font-semibold text-[#68594B]">
              当前状态：{status?.console_lock_enabled ? "已开启（进入家长台需验证 PIN）" : "未开启（点击直接进入）"}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="password"
              inputMode="numeric"
              autoComplete="off"
              aria-label="验证家长 PIN 切换门禁"
              placeholder="输入当前 PIN 确认"
              value={lockPin}
              onChange={(e) => setLockPin(e.target.value)}
              className="min-w-0 flex-1 rounded-xl border border-[#2B241E]/25 bg-[#FAF5EB] px-3 py-1.5 text-xs font-semibold"
            />
            <button
              type="button"
              disabled={lockBusy || !status}
              onClick={() => void handleToggleLock()}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-extrabold text-white disabled:opacity-50 ${
                status?.console_lock_enabled ? "bg-[#D96B43]" : "bg-[#388660]"
              }`}
            >
              {status?.console_lock_enabled ? (
                <>
                  <Unlock className="h-3.5 w-3.5" /> 关闭门禁
                </>
              ) : (
                <>
                  <Lock className="h-3.5 w-3.5" /> 开启门禁
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {msg && <AccountMessage tone="ok">{msg}</AccountMessage>}
      {errMsg && <AccountMessage tone="error">{errMsg}</AccountMessage>}
    </div>
  );
}
