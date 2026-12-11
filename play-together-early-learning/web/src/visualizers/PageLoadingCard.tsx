import { Star } from "lucide-react";
import type { ReactElement } from "react";

interface Props {
  label: string;
  hint?: string;
}

export function PageLoadingCard({ label, hint }: Props): ReactElement {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-screen flex-col items-center justify-center px-6 py-12"
    >
      <div className="paper-card animate-pop flex flex-col items-center gap-3.5 rounded-3xl px-8 py-7 text-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[#D89216]/35 bg-[#FEF6E0] text-[#D89216]">
          <Star className="h-6 w-6 animate-pulse fill-[#D89216]" />
        </span>
        <div>
          <p className="text-base font-extrabold text-[#2B241E]">{label}</p>
          {hint && <p className="mt-1 text-xs font-semibold text-[#68594B]">{hint}</p>}
        </div>
      </div>
    </div>
  );
}
