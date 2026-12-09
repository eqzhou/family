import { KeyRound } from "lucide-react";
import { type FormEvent, type ReactElement, useState } from "react";
import { apiClient } from "../services/apiClient";
import { TokenIllustration } from "../visualizers/SvgIcons";

interface Props {
  onAuthenticated: () => Promise<void> | void;
}

export function FamilyPasscodeGate({ onAuthenticated }: Props): ReactElement {
  const [passcode, setPasscode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!passcode.trim() || submitting) return;
    setSubmitting(true);
    setError("");
    try {
      await apiClient.loginFamilyGate(passcode.trim());
      await onAuthenticated();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "口令验证未通过");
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
            一起玩 · 家庭私享绘本工坊
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#68594B]">
            首次在此设备打开请输入家庭访问口令，验证后 90 天内打开即用，无需孩子重复输入。
          </p>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="flex w-full flex-col gap-3.5">
          <label htmlFor="family-passcode-input" className="sr-only">
            家庭访问口令
          </label>
          <input
            id="family-passcode-input"
            type="password"
            autoComplete="current-password"
            aria-label="家庭访问口令"
            placeholder="输入家庭访问口令"
            value={passcode}
            onChange={(e) => setPasscode(e.target.value)}
            className="w-full rounded-2xl border-2 border-[#2B241E]/20 bg-[#FAF5EB] px-4 py-3 text-center text-lg font-extrabold tracking-widest transition focus:border-[#D96B43] focus:bg-white focus:outline-none"
          />
          {error && <p className="text-sm font-bold text-[#D96B43]">{error}</p>}
          <button
            type="submit"
            disabled={submitting || !passcode.trim()}
            className="tactile-btn inline-flex items-center justify-center gap-2 rounded-2xl border-[#225C3E] bg-[#388660] py-3.5 text-base font-extrabold text-white hover:bg-[#317855] disabled:opacity-50"
          >
            <KeyRound className="h-5 w-5" />
            {submitting ? "正在解锁..." : "进入家庭启蒙工坊"}
          </button>
        </form>
      </div>
    </div>
  );
}
