/**
 * Single-channel child-friendly speech director (zero overlapping / parallel voices):
 * - Monotonic speechEpoch + AbortController guarantees at most ONE voice ever plays.
 * - Supports "replace" (interrupt/latest-wins, default) and "queue" (strict FIFO serial).
 * - Client LRU Blob cache (200 entries) + clean fallback to Web Speech only for active epoch.
 */

import { canUseMicrophone, captureAndTranscribe } from "./microphone";

export { canUseMicrophone };

export type SpeechLang = "zh-CN" | "en-US";
export type SpeechMode = "replace" | "queue";

interface QueueItem {
  text: string;
  lang: SpeechLang;
  epoch: number;
  resolve: () => void;
}

const MAX_CACHE_ENTRIES = 200;
const SAME_TEXT_DEBOUNCE_MS = 350;

let speechEpoch = 0;
let activeAudio: HTMLAudioElement | null = null;
let activeAudioUrl: string | null = null;
let activePlaybackFinish: (() => void) | null = null;
let activeFetchAbort: AbortController | null = null;
let isCurrentlySpeaking = false;
let lastStartedKey = "";
let lastStartedAt = 0;

let queueRunning = false;
const speechQueue: QueueItem[] = [];
const audioBlobCache = new Map<string, Blob>();
const listeners = new Set<(speaking: boolean) => void>();

function notifySpeaking(state: boolean): void {
  if (isCurrentlySpeaking === state) return;
  isCurrentlySpeaking = state;
  listeners.forEach((fn) => fn(state));
}

export function subscribeSpeaking(fn: (speaking: boolean) => void): () => void {
  listeners.add(fn);
  fn(isCurrentlySpeaking);
  return () => {
    listeners.delete(fn);
  };
}

function cleanupActivePlayback(): void {
  if (activeFetchAbort) {
    activeFetchAbort.abort();
    activeFetchAbort = null;
  }
  if (activeAudio) {
    activeAudio.onended = null;
    activeAudio.onerror = null;
    try {
      activeAudio.pause();
      activeAudio.removeAttribute("src");
      activeAudio.load();
    } catch {
      // Ignore cleanup errors on detached media element
    }
    activeAudio = null;
  }
  if (activeAudioUrl) {
    URL.revokeObjectURL(activeAudioUrl);
    activeAudioUrl = null;
  }
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore Web Speech cancellation errors
    }
  }
  if (activePlaybackFinish) {
    const done = activePlaybackFinish;
    activePlaybackFinish = null;
    done();
  }
}

function flushQueue(): void {
  while (speechQueue.length > 0) {
    const item = speechQueue.shift();
    item?.resolve();
  }
}

export function stopSpeaking(): void {
  speechEpoch += 1;
  lastStartedKey = "";
  lastStartedAt = 0;
  flushQueue();
  cleanupActivePlayback();
  notifySpeaking(false);
}

function speakWithBrowserFallback(
  text: string,
  lang: SpeechLang,
  myEpoch: number,
): Promise<void> {
  return new Promise((resolve) => {
    if (
      myEpoch !== speechEpoch ||
      typeof window === "undefined" ||
      !("speechSynthesis" in window)
    ) {
      resolve();
      return;
    }

    let settled = false;
    let safetyTimer: number | null = null;
    const finish = () => {
      if (settled) return;
      settled = true;
      if (safetyTimer !== null) {
        window.clearTimeout(safetyTimer);
        safetyTimer = null;
      }
      if (activePlaybackFinish === finish) {
        activePlaybackFinish = null;
      }
      resolve();
    };
    activePlaybackFinish = finish;

    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = lang;
      utter.rate = lang === "en-US" ? 0.84 : 0.92;
      utter.pitch = 1.06;
      utter.onend = () => finish();
      utter.onerror = () => finish();
      safetyTimer = window.setTimeout(finish, Math.max(5000, text.length * 360));
      notifySpeaking(true);
      window.speechSynthesis.speak(utter);
    } catch {
      finish();
    }
  });
}

function playAudioBlob(blob: Blob, myEpoch: number): Promise<boolean> {
  if (myEpoch !== speechEpoch) {
    return Promise.resolve(true);
  }
  cleanupActivePlayback();
  if (myEpoch !== speechEpoch) {
    return Promise.resolve(true);
  }

  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    audio.preload = "auto";
    activeAudio = audio;
    activeAudioUrl = url;

    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      if (activeAudio === audio) {
        audio.onended = null;
        audio.onerror = null;
        activeAudio = null;
      }
      if (activeAudioUrl === url) {
        URL.revokeObjectURL(url);
        activeAudioUrl = null;
      }
      if (activePlaybackFinish === stopResolve) {
        activePlaybackFinish = null;
      }
      resolve(ok);
    };
    const stopResolve = () => finish(true);
    activePlaybackFinish = stopResolve;

    audio.onended = () => finish(true);
    audio.onerror = () => finish(false);
    notifySpeaking(true);

    audio.play().catch(() => {
      // Cancelled mid-start -> treat as cleanly stopped, never trigger fallback
      if (myEpoch !== speechEpoch) {
        finish(true);
      } else {
        finish(false);
      }
    });
  });
}

async function fetchTtsBlob(
  text: string,
  lang: SpeechLang,
  myEpoch: number,
): Promise<Blob | null> {
  const cacheKey = `${lang}|${text}`;
  const cached = audioBlobCache.get(cacheKey);
  if (cached) {
    // Refresh LRU recency
    audioBlobCache.delete(cacheKey);
    audioBlobCache.set(cacheKey, cached);
    return cached;
  }

  const controller = new AbortController();
  activeFetchAbort = controller;
  try {
    const res = await fetch("/api/speech/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        text,
        voice: lang === "en-US" ? "coral" : "nova",
        speed: lang === "en-US" ? 0.86 : 0.94,
      }),
    });
    if (myEpoch !== speechEpoch || res.status !== 200) {
      return null;
    }
    const blob = await res.blob();
    if (myEpoch !== speechEpoch || blob.size === 0) {
      return null;
    }
    if (audioBlobCache.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = audioBlobCache.keys().next().value;
      if (oldestKey) audioBlobCache.delete(oldestKey);
    }
    audioBlobCache.set(cacheKey, blob);
    return blob;
  } catch {
    return null;
  } finally {
    if (activeFetchAbort === controller) {
      activeFetchAbort = null;
    }
  }
}

async function runSingleUtterance(
  text: string,
  lang: SpeechLang,
  myEpoch: number,
): Promise<void> {
  if (myEpoch !== speechEpoch) return;
  notifySpeaking(true);

  const blob = await fetchTtsBlob(text, lang, myEpoch);
  if (myEpoch !== speechEpoch) return;

  if (blob) {
    const playedOk = await playAudioBlob(blob, myEpoch);
    if (playedOk || myEpoch !== speechEpoch) {
      return;
    }
  }

  if (myEpoch !== speechEpoch) return;
  await speakWithBrowserFallback(text, lang, myEpoch);
}

async function drainQueue(): Promise<void> {
  if (queueRunning) return;
  queueRunning = true;
  try {
    while (speechQueue.length > 0) {
      const next = speechQueue.shift();
      if (!next) continue;
      if (next.epoch !== speechEpoch) {
        next.resolve();
        continue;
      }
      await runSingleUtterance(next.text, next.lang, next.epoch);
      next.resolve();
    }
  } finally {
    queueRunning = false;
    if (speechQueue.length === 0 && !activeAudio && !activeFetchAbort) {
      notifySpeaking(false);
    }
  }
}

export function speakText(
  text: string,
  lang: SpeechLang = "zh-CN",
  options?: { mode?: SpeechMode },
): Promise<void> {
  const trimmed = text.trim();
  if (!trimmed) return Promise.resolve();

  const mode = options?.mode ?? "replace";
  const dedupKey = `${lang}|${trimmed}`;
  const now = Date.now();

  // Prevent choppy double-tap restarts on the exact same phrase within 350ms
  if (
    mode === "replace" &&
    isCurrentlySpeaking &&
    dedupKey === lastStartedKey &&
    now - lastStartedAt < SAME_TEXT_DEBOUNCE_MS
  ) {
    return Promise.resolve();
  }

  if (mode === "replace") {
    speechEpoch += 1;
    flushQueue();
    cleanupActivePlayback();
  }

  const myEpoch = speechEpoch;
  lastStartedKey = dedupKey;
  lastStartedAt = now;

  return new Promise<void>((resolve) => {
    speechQueue.push({ text: trimmed, lang, epoch: myEpoch, resolve });
    void drainQueue();
  });
}

export function enqueueSpeech(text: string, lang: SpeechLang = "zh-CN"): Promise<void> {
  return speakText(text, lang, { mode: "queue" });
}

export function recordAndTranscribe(durationMs = 2600): Promise<string | null> {
  return captureAndTranscribe(durationMs, stopSpeaking);
}
