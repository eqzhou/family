import { RefreshCw } from "lucide-react";
import type { ReactElement } from "react";

interface Props {
  message: string;
  onRetry: () => void;
  retryLabel?: string;
}

export function InlineRetryCard({
  message,
  onRetry,
  retryLabel = "再试一次",
}: Props): ReactElement {
  return (
    <div className="flex flex-col items-center gap-3 rounded-3xl border-2 border-[#D96B43] bg-[#FFF5EE] px-6 py-6 text-center">
      <p className="text-base font-extrabold text-[#D96B43]">{message}</p>
      <button
        type="button"
        onClick={onRetry}
        className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#2B241E] bg-[#F6D58E] px-5 py-2 text-sm font-extrabold text-[#2B241E] shadow-xs transition hover:scale-105 active:scale-95"
      >
        <RefreshCw className="h-4 w-4" />
        {retryLabel}
      </button>
    </div>
  );
}
