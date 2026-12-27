import { type FormEvent, type ReactElement, useEffect, useRef, useState } from "react";
import { Eye, EyeOff, KeyRound, Lock, UserRound } from "lucide-react";
import { useAuth } from "../services/authContext";
import { resolveAuthGatePresentation } from "../services/authGateState";
import { readInviteCodeFromSearch, stripInviteQueryParam } from "../services/inviteLink";
import { TokenIllustration } from "../visualizers/SvgIcons";

export function AuthGateView(): ReactElement {
  const { authStatus, login, register, rateLimitMessage } = useAuth();
  const gate = resolveAuthGatePresentation(authStatus);
  const { hasUsers, inviteRequired, bootstrapBlocked, showInviteInput, registerDisabled } = gate;
  const [inviteCode, setInviteCode] = useState(() => readInviteCodeFromSearch(window.location.search));
  const inviteFromUrlRef = useRef(Boolean(inviteCode));
  const [mode, setMode] = useState<"login" | "register">(() =>
    inviteFromUrlRef.current ? "register" : hasUsers ? "login" : "register",
  );
  const [userToggledMode, setUserToggledMode] = useState(false);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [displayName, setDisplayName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!userToggledMode && authStatus) {
      setMode(inviteFromUrlRef.current ? "register" : authStatus.hasUsers ? "login" : "register");
    }
  }, [authStatus, userToggledMode]);

  const clearInviteQuery = (): void => {
    if (!inviteFromUrlRef.current) return;
    stripInviteQueryParam();
    inviteFromUrlRef.current = false;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (!username.trim() || !password) {
      setError("请输入用户名和密码");
      return;
    }
    if (mode === "register") {
      if (bootstrapBlocked) {
        setError(gate.blockedSubmitError);
        return;
      }
      if (inviteRequired && !inviteCode.trim()) {
        setError("请输入邀请码");
        return;
      }
    }
    setSubmitting(true);
    setError("");
    try {
      const authenticatedUser = mode === "login"
        ? await login(username.trim(), password)
        : await register({
          username: username.trim(),
          password,
          display_name: displayName.trim() || undefined,
          invite_code: inviteCode.trim().toUpperCase() || undefined,
        });
      if (authenticatedUser) clearInviteQuery();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "认证请求失败，请稍后重试");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-6 py-12 text-center">
      <div className="paper-card flex w-full flex-col items-center gap-5 rounded-3xl p-8">
        <div className="animate-float-slow">
          <TokenIllustration iconKey="hero_family_banner" size={142} />
        </div>
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#2B241E]">
            一起玩 · 家庭启蒙绘本工坊
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#68594B]">{gate.subtitle}</p>
        </div>

        {gate.noticeTone === "blocked" && (
          <p
            role="alert"
            className="rounded-2xl border-2 border-[#D96B43] bg-[#FFF5EE] px-4 py-3 text-sm font-bold text-[#B84A24]"
          >
            {gate.noticeText}
          </p>
        )}

        {gate.noticeTone === "warning" && (
          <p className="rounded-2xl border-2 border-[#F6D58E] bg-[#FFF9E6] px-4 py-3 text-sm font-bold text-[#7D520A]">
            {gate.noticeText}
          </p>
        )}

        <div className="flex w-full gap-1.5 rounded-2xl border border-[#2B241E]/10 bg-[#FAF5EB] p-1">
          <button
            type="button"
            aria-pressed={mode === "login"}
            onClick={() => {
              setUserToggledMode(true);
              setMode("login");
              setError("");
            }}
            className={`flex-1 rounded-xl px-3 py-2 text-sm font-extrabold transition ${
              mode === "login"
                ? "bg-[#388660] text-white shadow-xs"
                : "text-[#68594B] hover:text-[#2B241E]"
            }`}
          >
            登录
          </button>
          <button
            type="button"
            aria-pressed={mode === "register"}
            onClick={() => {
              setUserToggledMode(true);
              setMode("register");
              setError("");
            }}
            className={`flex-1 rounded-xl px-3 py-2 text-sm font-extrabold transition ${
              mode === "register"
                ? "bg-[#D96B43] text-white shadow-xs"
                : "text-[#68594B] hover:text-[#2B241E]"
            }`}
          >
            注册
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="flex w-full flex-col gap-3.5 text-left">
          <label htmlFor="auth-username" className="sr-only">
            用户名
          </label>
          <div className="paper-input flex items-center gap-2.5 rounded-2xl px-4 py-3">
            <UserRound className="h-5 w-5 shrink-0 text-[#68594B]" />
            <input
              id="auth-username"
              type="text"
              autoComplete="username"
              aria-label="用户名"
              placeholder="用户名"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full bg-transparent text-base font-bold text-[#2B241E] outline-none placeholder:font-semibold placeholder:text-[#8C7B6B]"
            />
          </div>
          <label htmlFor="auth-password" className="sr-only">
            密码
          </label>
          <div className="paper-input flex items-center gap-2.5 rounded-2xl px-4 py-3">
            <Lock className="h-5 w-5 shrink-0 text-[#68594B]" />
            <input
              id="auth-password"
              type={showPassword ? "text" : "password"}
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              aria-label="密码"
              placeholder="密码"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full bg-transparent text-base font-bold text-[#2B241E] outline-none placeholder:font-semibold placeholder:text-[#8C7B6B]"
            />
            <button
              type="button"
              aria-label={showPassword ? "隐藏密码" : "显示密码"}
              onClick={() => setShowPassword((v) => !v)}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#68594B] hover:bg-[#F3EAD8] hover:text-[#2B241E]"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>

          {mode === "register" && (
            <>
              <label htmlFor="auth-display-name" className="sr-only">
                显示名称
              </label>
              <input
                id="auth-display-name"
                type="text"
                aria-label="显示名称（可选）"
                placeholder="显示名称（可选）"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="paper-input w-full rounded-2xl px-4 py-3 text-base font-bold outline-none placeholder:font-semibold placeholder:text-[#8C7B6B]"
              />
              {showInviteInput && (
                <>
                  <label htmlFor="auth-invite-code" className="sr-only">
                    邀请码
                  </label>
                  <input
                    id="auth-invite-code"
                    type="text"
                    aria-label="邀请码"
                    placeholder="邀请码"
                    value={inviteCode}
                    onChange={(e) => setInviteCode(e.target.value)}
                    className="paper-input w-full rounded-2xl px-4 py-3 text-base font-bold uppercase outline-none placeholder:font-semibold placeholder:normal-case placeholder:text-[#8C7B6B]"
                  />
                  {inviteFromUrlRef.current && (
                    <p className="text-center text-xs font-bold text-[#388660]">
                      已从邀请链接自动填入邀请码
                    </p>
                  )}
                </>
              )}
            </>
          )}

          {error && (
            <p role="alert" className="text-center text-sm font-bold text-[#C64E27]">
              {error}
            </p>
          )}
          {rateLimitMessage && (
            <p role="alert" className="text-center text-sm font-bold text-[#C64E27]">
              {rateLimitMessage}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting || (mode === "register" && registerDisabled)}
            className="tactile-btn inline-flex items-center justify-center gap-2 rounded-2xl border-[#225C3E] bg-[#388660] py-3.5 text-base font-extrabold text-white hover:bg-[#317855] disabled:opacity-50"
          >
            <KeyRound className="h-5 w-5" />
            {submitting
              ? "正在验证..."
              : mode === "login"
                ? "进入工坊"
                : gate.registerSubmitLabel}
          </button>
        </form>
        <p className="text-[11px] font-semibold leading-relaxed text-[#7E6D5D]">
          用 iPhone Safari「添加到主屏幕」后，首次打开可能需要登录。登录有效期内可直接进入。
        </p>
      </div>
    </div>
  );
}
