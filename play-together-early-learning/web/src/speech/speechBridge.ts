/**
 * Single-channel child-friendly speech director (zero overlapping / parallel voices):
 * - Monotonic speechEpoch + AbortController guarantees at most ONE voice ever plays.
 * - speakText returns Promise<boolean> (true = finished naturally, false = interrupted/debounced).
 * - speakSequence queues multi-part utterances atomically under ONE epoch so interruption never leaks.
 * - Low-level DOM Audio / Web Speech / fetch I/O lives in ./speechPlayback.ts.
 */

import { canUseMicrophone, captureAndTranscribe, type RecordOptions } from "./microphone.ts";
import {
  cleanupActivePlayback,
  fetchTtsBlob,
  hasActivePlayback,
  playAudioBlob,
  setActiveAudioVolume,
  type SpeechLang,
  type SpeechVoiceOptions,
  speakWithBrowserFallback,
} from "./speechPlayback.ts";

export { canUseMicrophone };
export type { SpeechLang };
export type { SpeechVoiceOptions } from "./speechPlayback.ts";
export type SpeechMode = "replace" | "queue";

interface QueueItem {
  text: string;
  lang: SpeechLang;
  voice?: string;
  speed?: number;
  style?: string;
  volume?: number;
  epoch: number;
  resolve: (completed: boolean) => void;
}

const SAME_TEXT_DEBOUNCE_MS = 350;

let speechEpoch = 0;
let isCurrentlySpeaking = false;
let lastStartedKey = "";
let lastStartedAt = 0;
let queueRunning = false;
let speechFadeTimer: number | null = null;
const speechQueue: QueueItem[] = [];
const listeners = new Set<(speaking: boolean) => void>();

function notifySpeaking(state: boolean): void {
  if (isCurrentlySpeaking === state) return;
  isCurrentlySpeaking = state;
  listeners.forEach((fn) => fn(state));
}

export function getSpeechEpoch(): number {
  return speechEpoch;
}

export function subscribeSpeaking(fn: (speaking: boolean) => void): () => void {
  listeners.add(fn);
  fn(isCurrentlySpeaking);
  return () => {
    listeners.delete(fn);
  };
}

function flushQueue(): void {
  while (speechQueue.length > 0) {
    const item = speechQueue.shift();
    item?.resolve(false);
  }
}

function clearSpeechFade(): void {
  if (speechFadeTimer !== null && typeof window !== "undefined") {
    window.clearInterval(speechFadeTimer);
  }
  speechFadeTimer = null;
}

export function stopSpeaking(): void {
  clearSpeechFade();
  speechEpoch += 1;
  lastStartedKey = "";
  lastStartedAt = 0;
  flushQueue();
  cleanupActivePlayback();
  notifySpeaking(false);
}

export function fadeOutAndStopSpeech(seconds = 2.0): void {
  clearSpeechFade();
  if (typeof window === "undefined" || !hasActivePlayback()) {
    stopSpeaking();
    return;
  }
  const myEpoch = speechEpoch;
  const totalMs = Math.max(250, Math.round(seconds * 1000));
  const steps = 12;
  const stepMs = Math.max(20, Math.round(totalMs / steps));
  let step = 0;
  const startVolume = setActiveAudioVolume(1);
  if (startVolume !== null) setActiveAudioVolume(startVolume);
  const baseVol = startVolume ?? 1;
  speechFadeTimer = window.setInterval(() => {
    if (myEpoch !== speechEpoch) {
      clearSpeechFade();
      return;
    }
    step += 1;
    const ratio = Math.max(0, 1 - step / steps);
    setActiveAudioVolume(baseVol * ratio);
    if (step >= steps) {
      clearSpeechFade();
      stopSpeaking();
    }
  }, stepMs);
}

async function runSingleUtterance(
  text: string,
  lang: SpeechLang,
  myEpoch: number,
  voiceOpts?: SpeechVoiceOptions,
): Promise<boolean> {
  const isCurrent = () => myEpoch === speechEpoch;
  if (!isCurrent()) return false;
  notifySpeaking(true);

  const blob = await fetchTtsBlob(text, lang, isCurrent, voiceOpts);
  if (!isCurrent()) return false;

  if (blob) {
    const playedOk = await playAudioBlob(
      blob,
      text.length,
      isCurrent,
      notifySpeaking,
      voiceOpts?.volume ?? 1,
    );
    if (playedOk) return isCurrent();
    if (!isCurrent()) return false;
  }

  if (!isCurrent()) return false;
  return speakWithBrowserFallback(text, lang, isCurrent, notifySpeaking, voiceOpts);
}

async function drainQueue(): Promise<void> {
  if (queueRunning) return;
  queueRunning = true;
  try {
    while (speechQueue.length > 0) {
      const next = speechQueue.shift();
      if (!next) continue;
      if (next.epoch !== speechEpoch) {
        next.resolve(false);
        continue;
      }
      const completed = await runSingleUtterance(next.text, next.lang, next.epoch, next);
      next.resolve(completed && next.epoch === speechEpoch);
    }
  } finally {
    queueRunning = false;
    if (speechQueue.length === 0 && !hasActivePlayback()) {
      notifySpeaking(false);
    }
  }
}

export function speakText(
  text: string,
  lang: SpeechLang = "zh-CN",
  options?: { mode?: SpeechMode; voice?: string; speed?: number; style?: string },
): Promise<boolean> {
  const trimmed = text.trim();
  if (!trimmed) return Promise.resolve(false);

  const mode = options?.mode ?? "replace";
  const dedupKey = `${lang}|${options?.voice?.trim() || ""}|${options?.style?.trim() || ""}|${options?.speed ?? ""}|${trimmed}`;
  const now = Date.now();

  if (
    mode === "replace" &&
    isCurrentlySpeaking &&
    dedupKey === lastStartedKey &&
    now - lastStartedAt < SAME_TEXT_DEBOUNCE_MS
  ) {
    return Promise.resolve(false);
  }

  if (mode === "replace") {
    speechEpoch += 1;
    flushQueue();
    cleanupActivePlayback();
  }

  const myEpoch = speechEpoch;
  lastStartedKey = dedupKey;
  lastStartedAt = now;

  return new Promise<boolean>((resolve) => {
    speechQueue.push({
      text: trimmed,
      lang,
      voice: options?.voice,
      speed: options?.speed,
      style: options?.style,
      epoch: myEpoch,
      resolve,
    });
    void drainQueue();
  });
}

export function enqueueSpeech(
  text: string,
  lang: SpeechLang = "zh-CN",
  options?: { voice?: string; speed?: number; style?: string },
): Promise<boolean> {
  return speakText(text, lang, { ...options, mode: "queue" });
}

export function speakSequence(
  items: Array<{
    text: string;
    lang: SpeechLang;
    voice?: string;
    speed?: number;
    style?: string;
    volume?: number;
  }>,
): Promise<boolean> {
  const clean = items
    .map((item) => ({ ...item, text: item.text.trim() }))
    .filter((item) => item.text.length > 0);
  if (clean.length === 0) return Promise.resolve(false);

  speechEpoch += 1;
  flushQueue();
  cleanupActivePlayback();
  const myEpoch = speechEpoch;
  lastStartedKey = `${clean[0].lang}|${clean[0].voice?.trim() || ""}|${clean[0].style?.trim() || ""}|${clean[0].speed ?? ""}|${clean[0].text}`;
  lastStartedAt = Date.now();

  const promises = clean.map(
    (item) =>
      new Promise<boolean>((resolve) => {
        speechQueue.push({ ...item, epoch: myEpoch, resolve });
      }),
  );
  void drainQueue();
  return Promise.all(promises).then((results) => results.every(Boolean));
}

export function recordAndTranscribe(
  durationMs = 2600,
  options?: RecordOptions,
): Promise<string | null> {
  return captureAndTranscribe(durationMs, stopSpeaking, options);
}
