import { useEffect, useRef, useState } from "react";
import { canUseMicrophone, recordAndTranscribe, speakText, stopSpeaking } from "../speech/speechBridge";
import { playGentleNudge, playSuccessChime } from "../speech/soundEffects";
import { heardTargetWord } from "./vocabQuiz";

export function useVocabReading(word: string, onMatch: (attempt: number) => void) {
  const [recording, setRecording] = useState(false);
  const [done, setDone] = useState(false);
  const [message, setMessage] = useState("");
  const [allowSelf, setAllowSelf] = useState(false);
  const active = useRef<AbortController | null>(null);
  const attempts = useRef(0);
  const micAvailable = canUseMicrophone();

  function cancelRecording() {
    if (!active.current) return;
    active.current.abort();
    active.current = null;
    setRecording(false);
    setMessage("跟读已暂停，准备好再试吧。");
  }

  useEffect(() => {
    const pause = () => {
      if (document.hidden) cancelRecording();
    };
    document.addEventListener("visibilitychange", pause);
    return () => {
      document.removeEventListener("visibilitychange", pause);
      active.current?.abort();
      active.current = null;
      stopSpeaking();
    };
  }, []);

  function reset(previousAttempts = 0) {
    stopSpeaking();
    attempts.current = previousAttempts;
    setDone(false);
    setMessage("");
    setAllowSelf(previousAttempts >= 2);
  }

  function selfConfirm() {
    if (done || active.current || (micAvailable && !allowSelf)) return;
    setDone(true);
    setMessage(`跟读完成！再听一遍 ${word} 吧。`);
    void speakText(word, "en-US");
  }

  async function record() {
    if (done || active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setRecording(true);
    setMessage("我在听，读一读吧。");
    try {
      const heard = await recordAndTranscribe(2800, { language: "en", signal: controller.signal });
      if (controller.signal.aborted) return;
      if (!heard?.trim()) {
        setAllowSelf(true);
        setMessage("没听清，可以再试，也可以跟着示范读。");
        return;
      }
      attempts.current = Math.min(100, attempts.current + 1);
      if (heardTargetWord(heard, word)) {
        playSuccessChime();
        setDone(true);
        setMessage(`听到你读出 “${word}” 啦！`);
        onMatch(attempts.current);
        void speakText(`Awesome! ${word}!`, "en-US");
      } else {
        playGentleNudge();
        if (attempts.current >= 2) setAllowSelf(true);
        setMessage(`一起慢慢读 “${word}” 吧。`);
        void speakText(word, "en-US", { speed: 0.75 });
      }
    } finally {
      if (active.current === controller) {
        active.current = null;
        setRecording(false);
      }
    }
  }

  return {
    recording, done, message, micAvailable, allowSelf: !micAvailable || allowSelf,
    selfConfirm, record, reset, cancelRecording, getAttempts: () => attempts.current,
  };
}
