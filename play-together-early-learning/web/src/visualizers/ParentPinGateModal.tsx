import { Lock, X } from "lucide-react";
import { type FormEvent, type ReactElement, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { apiClient } from "../services/apiClient";

interface Props {
  onVerified: (verifiedPin: string) => void;
  onCancel: () => void;
  description?: string;
}

export function ParentPinGateModal({ onVerified, onCancel, description }: Props): ReactElement {
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [errMsg, setErrMsg] = useState("");

  const requestId = useRef(0);
  const cancel = useCallback(() => {
    requestId.current += 1;
    onCancel();
  }, [onCancel]);
  useLayoutEffect(() => () => { requestId.current += 1; }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") cancel();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [cancel]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy || !pin.trim()) return;
    const id = ++requestId.current;
    setBusy(true);
    setErrMsg("");
    try {
      const res = await apiClient.verifyParentPin(pin.trim());
      if (id !== requestId.current) return;
      if (!res.verified) {
        setErrMsg("家长 PIN 码不正确，请重试");
        return;
      }
      const verified = pin.trim();
      setPin("");
      onVerified(verified);
    } catch (err: unknown) {
      if (id !== requestId.current) return;
      setErrMsg(err instanceof Error ? err.message : "验证失败，请稍后重试");
    } finally {
      if (id === requestId.current) setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="验证家长 PIN"
      className="animate-backdrop-in fixed inset-0 z-50 flex items-center justify-center bg-[#2B241E]/45 p-4 backdrop-blur-xs"
      onClick={cancel}
    >
      <div
        className="paper-card animate-modal-in w-full max-w-sm rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FEF6E0] text-[#D96B43]">
              <Lock className="h-5 w-5" />
            </span>
            <h2 className="text-lg font-extrabold text-[#2B241E]">请输入家长 PIN</h2>
          </div>
          <button
            type="button"
            aria-label="关闭验证窗口"
            onClick={cancel}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-[#FAF6EE] text-[#68594B] hover:bg-[#F3EAD8]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-2 text-xs font-semibold leading-relaxed text-[#68594B]">
          {description ?? "已开启家长档案台防误触门禁，验证通过后即可管理档案、心愿与打印练习纸。"}
        </p>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 flex flex-col gap-3">
          <input
            type="password"
            inputMode="numeric"
            autoFocus
            autoComplete="off"
            aria-label="家长数字 PIN 码"
            placeholder="输入 4–8 位家长数字 PIN"
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            className="paper-input rounded-2xl border-2 border-[#2B241E]/25 bg-[#FAF5EB] px-4 py-2.5 text-center text-lg font-extrabold tracking-widest outline-none"
          />
          {errMsg && (
            <p role="alert" className="text-center text-xs font-extrabold text-[#D96B43]">
              {errMsg}
            </p>
          )}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={cancel}
              className="rounded-xl border border-[#2B241E]/20 bg-[#FAF6EE] py-2.5 text-sm font-bold text-[#68594B]"
            >
              返回陪伴
            </button>
            <button
              type="submit"
              disabled={busy || !pin.trim()}
              className="rounded-xl border-2 border-[#2B241E] bg-[#388660] py-2.5 text-sm font-extrabold text-white disabled:opacity-50"
            >
              {busy ? "验证中..." : "确认进入"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
