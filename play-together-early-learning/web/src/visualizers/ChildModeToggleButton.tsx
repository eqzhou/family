import { RefreshCw } from "lucide-react";
import { type ReactElement, useState } from "react";
import { stopSpeaking } from "../speech/speechBridge";
import { playTapPop } from "../speech/soundEffects";
import type { AgeInteractionMode } from "../types/api";
import { ParentPinGateModal } from "./ParentPinGateModal";

interface Props {
  isDirector: boolean;
  switchingMode: boolean;
  consoleLockEnabled: boolean;
  onToggleMode: (nextMode: AgeInteractionMode, parentPin?: string) => void;
}

export function ChildModeToggleControl({
  isDirector,
  switchingMode,
  consoleLockEnabled,
  onToggleMode,
}: Props): ReactElement {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pinOpen, setPinOpen] = useState(false);
  const nextMode: AgeInteractionMode = isDirector ? "explorer" : "director";

  return (
    <>
      <button
        type="button"
        aria-expanded={confirmOpen}
        disabled={switchingMode}
        onClick={() => {
          stopSpeaking();
          playTapPop();
          setConfirmOpen((open) => !open);
        }}
        className="ml-auto inline-flex min-h-11 items-center gap-1.5 rounded-full border border-[#2B241E]/18 bg-[#FFFDF8] px-3.5 py-1.5 text-xs font-extrabold text-[#68594B] transition hover:bg-[#F3EAD8] disabled:opacity-50"
      >
        <RefreshCw className={`h-3.5 w-3.5 ${switchingMode ? "animate-spin" : ""}`} />
        {isDirector ? "亲子陪玩" : "自主探索"} · 家长切换
      </button>

      {confirmOpen && (
        <section className="paper-card order-last flex basis-full flex-wrap items-center gap-3 rounded-2xl p-4">
          <p className="flex-1 basis-56 text-sm font-semibold">
            {isDirector ? "切换后，孩子可以自己点图答题。" : "切换后，由大人拿着游戏卡陪孩子玩。"}
            数学和英语会换成对应模式的活动。
            {consoleLockEnabled ? "（已开启家长 PIN 门禁，确认时需验证 PIN）" : ""}
          </p>
          <button
            type="button"
            className="min-h-11 px-3 text-sm font-bold text-[#68594B]"
            onClick={() => setConfirmOpen(false)}
          >
            保持原样
          </button>
          <button
            type="button"
            className="min-h-11 rounded-full bg-[#327451] px-5 text-sm font-bold text-white"
            onClick={() => {
              setConfirmOpen(false);
              if (consoleLockEnabled) {
                setPinOpen(true);
              } else {
                onToggleMode(nextMode);
              }
            }}
          >
            {consoleLockEnabled ? "验证 PIN 并切换" : "确认切换"}
          </button>
        </section>
      )}

      {pinOpen && (
        <ParentPinGateModal
          description="已开启家长门禁，验证家长 PIN 后即可切换宝贝的学习模式。"
          onCancel={() => setPinOpen(false)}
          onVerified={(verifiedPin) => {
            setPinOpen(false);
            onToggleMode(nextMode, verifiedPin);
          }}
        />
      )}
    </>
  );
}
