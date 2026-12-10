import { ArrowLeft, LogOut, RefreshCw, ShieldAlert } from "lucide-react";
import type { ReactElement } from "react";

interface Props {
  userDisplayName: string;
  pending: boolean;
  errorMessage: string | null;
  onRetryLogout: () => void;
  onResumeSession: () => void;
}

export function LogoutGuardCard({
  userDisplayName,
  pending,
  errorMessage,
  onRetryLogout,
  onResumeSession,
}: Props): ReactElement {
  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-6 py-12 text-center">
      <div className="paper-card flex w-full flex-col items-center gap-5 rounded-3xl p-8">
        <div
          className={`flex h-14 w-14 items-center justify-center rounded-2xl ${
            pending ? "bg-[#FEF6E0] text-[#D89216]" : "bg-[#FFF5EE] text-[#D96B43]"
          }`}
        >
          {pending ? (
            <LogOut className="h-7 w-7 animate-pulse" />
          ) : (
            <ShieldAlert className="h-7 w-7" />
          )}
        </div>

        <div>
          <h1 className="text-xl font-extrabold tracking-tight text-[#2B241E]">
            {pending ? "正在安全退出账号..." : "退出未完成 · 账号仍处于登录态"}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#68594B]">
            {pending
              ? `正在通知服务器吊销「${userDisplayName}」的登录会话，请稍候。`
              : `为避免共用设备误判已安全登出，已暂停展示「${userDisplayName}」的孩子学习内容。`}
          </p>
        </div>

        {!pending && errorMessage && (
          <div
            role="alert"
            className="w-full rounded-2xl border-2 border-[#D96B43] bg-[#FFF5EE] px-4 py-3 text-sm font-bold text-[#D96B43]"
          >
            {errorMessage}
          </div>
        )}

        <div className="flex w-full flex-col gap-2.5">
          <button
            type="button"
            disabled={pending}
            onClick={onRetryLogout}
            className="tactile-btn inline-flex items-center justify-center gap-2 rounded-2xl border-[#A94A28] bg-[#D96B43] py-3 text-sm font-extrabold text-white hover:bg-[#C65B34] disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${pending ? "animate-spin" : ""}`} />
            {pending ? "正在向服务器确认退出..." : "重试退出"}
          </button>

          {!pending && (
            <button
              type="button"
              onClick={onResumeSession}
              className="inline-flex items-center justify-center gap-1.5 rounded-2xl border border-[#2B241E]/20 bg-[#FFFDF8] py-2.5 text-sm font-bold text-[#68594B] hover:bg-[#F3EAD8] hover:text-[#2B241E]"
            >
              <ArrowLeft className="h-4 w-4" />
              取消退出，返回当前账号
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
