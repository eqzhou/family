import { KeyRound, Save, UserRound } from "lucide-react";
import { type FormEvent, type ReactElement, useEffect, useState } from "react";
import { apiClient } from "../services/apiClient";
import { useAuth } from "../services/authContext";
import { AccountMessage } from "./AccountMessage";

export function AccountProfileCard({
  onPasswordChanged,
}: {
  onPasswordChanged?: () => void;
}): ReactElement {
  const { user, updateUser } = useAuth();
  const [displayName, setDisplayName] = useState(user?.display_name ?? "");
  const [nameSaving, setNameSaving] = useState(false);
  const [nameMsg, setNameMsg] = useState("");
  const [nameError, setNameError] = useState("");

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordMsg, setPasswordMsg] = useState("");
  const [passwordError, setPasswordError] = useState("");

  useEffect(() => {
    setDisplayName(user?.display_name ?? "");
  }, [user?.display_name]);

  const handleSaveName = async (e: FormEvent) => {
    e.preventDefault();
    if (nameSaving) return;
    const trimmed = displayName.trim();
    if (trimmed.length < 1 || trimmed.length > 40) {
      setNameError("显示名称需为 1–40 个字符");
      setNameMsg("");
      return;
    }
    setNameSaving(true);
    setNameError("");
    setNameMsg("");
    try {
      const result = await apiClient.updateDisplayName(trimmed);
      updateUser(result.user);
      setNameMsg("显示名称已更新");
    } catch (err: unknown) {
      setNameError(err instanceof Error ? err.message : "显示名称保存失败");
    } finally {
      setNameSaving(false);
    }
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    if (passwordSaving) return;
    if (newPassword.length < 8 || newPassword.length > 128) {
      setPasswordError("新密码长度需为 8–128 位");
      setPasswordMsg("");
      return;
    }
    if (!newPassword.trim()) {
      setPasswordError("新密码不能全部为空格");
      setPasswordMsg("");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("两次输入的新密码不一致");
      setPasswordMsg("");
      return;
    }
    setPasswordSaving(true);
    setPasswordError("");
    setPasswordMsg("");
    try {
      const res = await apiClient.changePassword(currentPassword, newPassword);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordMsg(
        `密码已更新，已下线其他 ${res.revoked_other_sessions} 台登录设备（当前设备保持登录）`,
      );
      onPasswordChanged?.();
    } catch (err: unknown) {
      // Backend returns 400 (not 401) for a wrong current password, so the
      // global session guard stays untouched and the form keeps its state.
      setPasswordError(err instanceof Error ? err.message : "修改密码失败");
    } finally {
      setPasswordSaving(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <form onSubmit={(e) => void handleSaveName(e)} className="flex flex-col gap-2.5">
        <label className="text-sm font-bold text-[#2B241E]" htmlFor="account-display-name">
          个人显示名称
        </label>
        <div className="flex items-center gap-2 rounded-2xl border-2 border-[#2B241E]/20 bg-[#FAF5EB] px-3.5 py-2.5">
          <UserRound className="h-4 w-4 text-[#68594B]" />
          <input
            id="account-display-name"
            type="text"
            maxLength={40}
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            className="w-full bg-transparent text-sm font-semibold outline-none"
          />
        </div>
        <button
          type="submit"
          disabled={nameSaving}
          className="inline-flex w-fit items-center gap-1.5 rounded-xl border-2 border-[#2B241E] bg-[#F6D58E] px-4 py-2 text-sm font-extrabold disabled:opacity-50"
        >
          <Save className="h-4 w-4" /> {nameSaving ? "保存中..." : "保存显示名称"}
        </button>
        {nameMsg && <AccountMessage tone="ok">{nameMsg}</AccountMessage>}
        {nameError && <AccountMessage tone="error">{nameError}</AccountMessage>}
      </form>

      <form onSubmit={(e) => void handleChangePassword(e)} className="flex flex-col gap-2.5">
        <label className="text-sm font-bold text-[#2B241E]" htmlFor="account-current-password">
          修改登录密码
        </label>
        <input
          id="account-current-password"
          type="password"
          autoComplete="current-password"
          placeholder="当前密码"
          value={currentPassword}
          onChange={(e) => setCurrentPassword(e.target.value)}
          className="rounded-2xl border-2 border-[#2B241E]/20 bg-[#FAF5EB] px-3.5 py-2.5 text-sm font-semibold outline-none"
        />
        <input
          type="password"
          autoComplete="new-password"
          placeholder="新密码（8–128 位）"
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          className="rounded-2xl border-2 border-[#2B241E]/20 bg-[#FAF5EB] px-3.5 py-2.5 text-sm font-semibold outline-none"
        />
        <input
          type="password"
          autoComplete="new-password"
          placeholder="再次输入新密码"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          className="rounded-2xl border-2 border-[#2B241E]/20 bg-[#FAF5EB] px-3.5 py-2.5 text-sm font-semibold outline-none"
        />
        <button
          type="submit"
          disabled={passwordSaving}
          className="inline-flex w-fit items-center gap-1.5 rounded-xl border-2 border-[#2B241E] bg-[#388660] px-4 py-2 text-sm font-extrabold text-white disabled:opacity-50"
        >
          <KeyRound className="h-4 w-4" />
          {passwordSaving ? "正在更新..." : "更新密码并下线其他设备"}
        </button>
        {passwordMsg && <AccountMessage tone="ok">{passwordMsg}</AccountMessage>}
        {passwordError && <AccountMessage tone="error">{passwordError}</AccountMessage>}
      </form>
    </div>
  );
}
