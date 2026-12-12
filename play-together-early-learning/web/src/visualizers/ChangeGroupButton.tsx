import { RefreshCw } from "lucide-react";
import { useId, useRef } from "react";
import { stopSpeaking } from "../speech/speechBridge";

export function ChangeGroupButton({ onChange, disabled }: { onChange: () => void; disabled: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  return (
    <>
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="dialog"
        onClick={() => { stopSpeaking(); dialog.current?.showModal(); }}
        className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-bold text-[#68594B] hover:bg-[#F3EAD8] disabled:opacity-50"
      >
        <RefreshCw className="size-4" /> 换一组
      </button>
      <dialog ref={dialog} aria-labelledby={title}
        className="paper-card m-auto w-[min(90vw,24rem)] rounded-3xl p-6 text-center text-[#2B241E] backdrop:bg-[#2B241E]/40">
        <h2 id={title} className="text-xl font-extrabold">要换一组吗？</h2>
        <p className="my-4 text-sm leading-relaxed text-[#68594B]">
          换组后就不能接着玩这一组了。已经得到的星星会保留。
        </p>
        <div className="grid grid-cols-2 gap-3">
          <button type="button" onClick={() => dialog.current?.close()}
            className="tactile-btn min-h-12 rounded-full border-[#225C3E] bg-[#327451] px-2 font-bold text-white">接着玩</button>
          <button type="button" disabled={disabled}
            onClick={() => { dialog.current?.close(); onChange(); }}
            className="tactile-btn min-h-12 rounded-full border-[#68594B]/30 bg-[#FAF6EE] px-2 font-bold">确认换组</button>
        </div>
      </dialog>
    </>
  );
}
