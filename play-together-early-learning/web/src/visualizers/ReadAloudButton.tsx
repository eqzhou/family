import { Square, Volume2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { getSpeechEpoch, speakText, stopSpeaking } from "../speech/speechBridge";

export function ReadAloudButton({ label, prompt }: { label: string; prompt: string }) {
  const active = useRef<number | null>(null);
  const [reading, setReading] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const stop = () => {
      if (active.current === getSpeechEpoch()) stopSpeaking();
      active.current = null;
    };
    const onVisibility = () => {
      if (document.hidden) {
        stop();
        setReading(false);
      }
    };
    if (reading) document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      if (reading) stop();
    };
  }, [reading]);

  async function toggle() {
    if (active.current === getSpeechEpoch()) {
      stopSpeaking();
      active.current = null;
      setReading(false);
      return;
    }
    setFailed(false);
    setReading(true);
    const speech = speakText(prompt, "zh-CN", { style: "story_zh" });
    const epoch = getSpeechEpoch();
    active.current = epoch;
    const completed = await speech.catch(() => false);
    if (active.current !== epoch) return;
    active.current = null;
    setReading(false);
    setFailed(!completed && epoch === getSpeechEpoch());
  }

  return (
    <button type="button" aria-label={reading ? "停止朗读" : failed ? `点我重试，${label}` : label}
      onClick={() => void toggle()}
      className="flex shrink-0 flex-col items-center gap-1 rounded-2xl">
      <span className="grid size-12 place-items-center rounded-full border border-black/10 bg-white/90 text-[#504438] shadow-sm active:bg-[#FCE8B2]">
        {reading ? <Square className="size-4 fill-current" /> : <Volume2 className="size-6" />}
      </span>
      {failed && <span role="status" className="text-xs font-bold text-[#68594B]">点我重试</span>}
    </button>
  );
}
