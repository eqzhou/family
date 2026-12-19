import { useEffect, useRef, useState } from "react";
import {
  type ManualRecordingSession,
  startManualRecording,
  transcribeAudioBlob,
} from "../speech/manualRecorder";
import { recordAndTranscribe, speakText, stopSpeaking } from "../speech/speechBridge";
import { playGentleNudge, playSuccessChime } from "../speech/soundEffects";

export function useTheaterRecorder() {
  const [recording, setRecording] = useState(false);
  const [recastRecording, setRecastRecording] = useState(false);
  const [recastMessage, setRecastMessage] = useState("");
  const sessionRef = useRef<ManualRecordingSession | null>(null);
  const startingRef = useRef(false);
  const recastAbortRef = useRef<AbortController | null>(null);
  const blobUrlsRef = useRef<string[]>([]);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      recastAbortRef.current?.abort();
      recastAbortRef.current = null;
      sessionRef.current?.cancel();
      sessionRef.current = null;
      blobUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      blobUrlsRef.current = [];
    };
  }, []);

  const clearRecordedClips = () => {
    recastAbortRef.current?.abort();
    recastAbortRef.current = null;
    sessionRef.current?.cancel();
    sessionRef.current = null;
    setRecording(false);
    setRecastMessage("");
    blobUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    blobUrlsRef.current = [];
  };

  const cancelActiveRecording = () => {
    recastAbortRef.current?.abort();
    recastAbortRef.current = null;
    sessionRef.current?.cancel();
    sessionRef.current = null;
    if (mountedRef.current) setRecording(false);
  };

  const finishBlob = async (
    blob: Blob | null,
    onResult: (heard: string | null, audioUrl?: string) => Promise<void> | void,
  ) => {
    if (mountedRef.current) setRecording(false);
    if (!blob || blob.size === 0) {
      await onResult(null);
      return;
    }
    const heard = await transcribeAudioBlob(blob, "en");
    if (!mountedRef.current) return;
    if (!heard) {
      await onResult(null);
      return;
    }
    const url = URL.createObjectURL(blob);
    blobUrlsRef.current.push(url);
    await onResult(heard, url);
  };

  const toggleVoiceCapture = async (
    onResult: (heard: string | null, audioUrl?: string) => Promise<void> | void,
  ) => {
    if (recording && sessionRef.current) {
      const active = sessionRef.current;
      sessionRef.current = null;
      const blob = await active.stop();
      await finishBlob(blob, onResult);
      return;
    }
    if (startingRef.current || sessionRef.current) return;
    startingRef.current = true;
    setRecastMessage("");
    let session: ManualRecordingSession | null = null;
    try {
      session = await startManualRecording({
        maxDurationMs: 6000,
        onBeforeRecord: stopSpeaking,
        onAutoStop: (blob) => {
          if (sessionRef.current) {
            sessionRef.current = null;
            void finishBlob(blob, onResult);
          }
        },
      });
    } finally {
      startingRef.current = false;
    }
    if (!session) {
      if (mountedRef.current) await onResult(null);
      return;
    }
    if (!mountedRef.current) {
      session.cancel();
      return;
    }
    sessionRef.current = session;
    setRecording(true);
  };

  const runRecastRepeatChallenge = async (recastSentence: string, onCelebrated?: () => void) => {
    if (recastRecording || !recastSentence.trim()) return;
    recastAbortRef.current?.abort();
    const ctrl = new AbortController();
    recastAbortRef.current = ctrl;
    setRecastRecording(true);
    setRecastMessage("金话筒亮起啦！跟着完整好句读一遍吧～");
    try {
      const heard = await recordAndTranscribe(4500, { language: "en", signal: ctrl.signal });
      if (!mountedRef.current || ctrl.signal.aborted) return;
      const targetTokens = recastSentence.toLowerCase().match(/[a-z]+/g) ?? [];
      const heardSet = new Set(heard?.toLowerCase().match(/[a-z]+/g) ?? []);
      const hits = targetTokens.filter((w) => heardSet.has(w)).length;
      if (heard && (hits >= Math.min(2, targetTokens.length) || hits / Math.max(1, targetTokens.length) >= 0.4)) {
        playSuccessChime();
        setRecastMessage(`太棒啦！金话筒跟读成功：“${recastSentence}”！`);
        onCelebrated?.();
        void speakText("Bravo! Super actor!", "en-US");
      } else {
        playGentleNudge();
        setRecastMessage("声音很勇敢！再听一遍完整好句，想再试也可以随时点哦～");
        void speakText(recastSentence, "en-US", { voice: "coral", style: "kid_cheerful" });
      }
    } finally {
      if (mountedRef.current) setRecastRecording(false);
    }
  };

  return {
    recording,
    recastRecording,
    recastMessage,
    clearRecastMessage: () => setRecastMessage(""),
    clearRecordedClips,
    cancelActiveRecording,
    toggleVoiceCapture,
    runRecastRepeatChallenge,
  };
}
