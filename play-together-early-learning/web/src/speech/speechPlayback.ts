/**
 * Low-level audio playback and TTS fetch helpers used by speechBridge.
 * Isolates DOM Audio / Web Speech / fetch AbortController I/O from queue scheduling.
 */

import { notifyAuthRequired, notifyRateLimit } from "../services/apiClient.ts";

export type SpeechLang = "zh-CN" | "en-US";

export interface SpeechVoiceOptions {
  voice?: string;
  speed?: number;
  style?: string;
  volume?: number;
}

const MAX_CACHE_ENTRIES = 200;

let activeAudio: HTMLAudioElement | null = null;
let activeAudioUrl: string | null = null;
let sharedAudioElement: HTMLAudioElement | null = null;
let audioUnlocked = false;
let unlockHooksBound = false;
let activeUtterance: SpeechSynthesisUtterance | null = null;
let activePlaybackFinish: (() => void) | null = null;
let activeFetchAbort: AbortController | null = null;
const audioBlobCache = new Map<string, Blob>();

const SILENT_UNLOCK_WAV =
  "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA";

function getOrCreateSharedAudio(): HTMLAudioElement | null {
  if (typeof Audio === "undefined") return null;
  if (!sharedAudioElement) {
    sharedAudioElement = new Audio();
    sharedAudioElement.preload = "auto";
  }
  return sharedAudioElement;
}

function primeAudioUnlock(): void {
  if (audioUnlocked) return;
  const audio = getOrCreateSharedAudio();
  if (!audio) return;
  audioUnlocked = true;
  if (activeAudio === audio) return;
  try {
    audio.muted = true;
    audio.src = SILENT_UNLOCK_WAV;
    const p = audio.play();
    if (p && typeof p.then === "function") {
      void p
        .then(() => {
          if (activeAudio !== audio) {
            audio.pause();
            audio.muted = false;
          }
        })
        .catch(() => {
          audioUnlocked = false;
          audio.muted = false;
        });
    } else {
      audio.muted = false;
    }
  } catch {
    audioUnlocked = false;
    audio.muted = false;
  }
}

if (typeof window !== "undefined" && !unlockHooksBound) {
  unlockHooksBound = true;
  const onGesture = () => primeAudioUnlock();
  window.addEventListener("pointerdown", onGesture, { capture: true, passive: true });
  window.addEventListener("touchstart", onGesture, { capture: true, passive: true });
  window.addEventListener("keydown", onGesture, { capture: true, passive: true });
}

export function clearAudioBlobCache(): void {
  audioBlobCache.clear();
}

export function hasActivePlayback(): boolean {
  return Boolean(activeAudio || activeFetchAbort || activeUtterance);
}

export function setActiveAudioVolume(volume: number): number | null {
  if (!activeAudio) return null;
  const current = activeAudio.volume;
  activeAudio.volume = Math.max(0, Math.min(1, volume));
  return current;
}

export function cleanupActivePlayback(): void {
  if (activeFetchAbort) {
    activeFetchAbort.abort();
    activeFetchAbort = null;
  }
  if (activeAudio) {
    activeAudio.onended = null;
    activeAudio.onerror = null;
    activeAudio.onabort = null;
    activeAudio.onloadedmetadata = null;
    try {
      activeAudio.pause();
      activeAudio.volume = 1;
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
  activeUtterance = null;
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

export function speakWithBrowserFallback(
  text: string,
  lang: SpeechLang,
  isCurrentEpoch: () => boolean,
  notifySpeaking: (speaking: boolean) => void,
  voiceOpts?: SpeechVoiceOptions,
): Promise<boolean> {
  return new Promise((resolve) => {
    if (
      !isCurrentEpoch() ||
      typeof window === "undefined" ||
      !("speechSynthesis" in window)
    ) {
      resolve(false);
      return;
    }

    let settled = false;
    let safetyTimer: number | null = null;
    const finish = (completed: boolean) => {
      if (settled) return;
      settled = true;
      if (safetyTimer !== null) {
        window.clearTimeout(safetyTimer);
        safetyTimer = null;
      }
      if (activePlaybackFinish === interruptFinish) {
        activePlaybackFinish = null;
      }
      activeUtterance = null;
      resolve(completed && isCurrentEpoch());
    };
    const interruptFinish = () => finish(false);
    activePlaybackFinish = interruptFinish;

    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = lang;
      utter.rate = typeof voiceOpts?.speed === "number" ? Math.max(0.65, Math.min(1.25, voiceOpts.speed)) : lang === "en-US" ? 0.84 : 0.92;
      utter.pitch = 1.06;
      utter.onend = () => finish(true);
      utter.onerror = () => finish(false);
      activeUtterance = utter;
      safetyTimer = window.setTimeout(() => {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // Ignore cancel error on timeout
        }
        finish(false);
      }, Math.max(5500, text.length * 360));
      notifySpeaking(true);
      window.speechSynthesis.speak(utter);
    } catch {
      finish(false);
    }
  });
}

export function playAudioBlob(
  blob: Blob,
  textLength: number,
  isCurrentEpoch: () => boolean,
  notifySpeaking: (speaking: boolean) => void,
  volume = 1,
): Promise<boolean> {
  if (!isCurrentEpoch()) return Promise.resolve(false);
  cleanupActivePlayback();
  if (!isCurrentEpoch()) return Promise.resolve(false);

  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const audio = getOrCreateSharedAudio() ?? new Audio();
    audio.muted = false;
    audio.volume = Math.max(0, Math.min(1, volume));
    audio.preload = "auto";
    audio.src = url;
    activeAudio = audio;
    activeAudioUrl = url;

    let settled = false;
    let safetyTimer: number | null = null;
    const armTimer = (ms: number) => {
      if (safetyTimer !== null) window.clearTimeout(safetyTimer);
      safetyTimer = window.setTimeout(() => finish(false), ms);
    };
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      if (safetyTimer !== null) {
        window.clearTimeout(safetyTimer);
        safetyTimer = null;
      }
      if (activeAudio === audio) {
        audio.onended = null;
        audio.onerror = null;
        audio.onabort = null;
        audio.onloadedmetadata = null;
        try {
          audio.pause();
        } catch {
          // Ignore pause errors
        }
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

    audio.onloadedmetadata = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        armTimer(Math.max(4500, Math.ceil(audio.duration * 1000) + 4500));
      }
    };
    audio.onended = () => finish(true);
    audio.onerror = () => finish(false);
    audio.onabort = () => finish(!isCurrentEpoch());
    armTimer(Math.max(12000, textLength * 320 + 6000));
    notifySpeaking(true);

    audio.play().catch(() => {
      finish(!isCurrentEpoch());
    });
  });
}

export async function fetchTtsBlob(
  text: string,
  lang: SpeechLang,
  isCurrentEpoch: () => boolean,
  voiceOpts?: SpeechVoiceOptions,
): Promise<Blob | null> {
  if (typeof window !== "undefined") primeAudioUnlock();
  const voice = voiceOpts?.voice?.trim() || "marin";
  const speed = typeof voiceOpts?.speed === "number"
    ? Math.max(0.65, Math.min(1.25, voiceOpts.speed))
    : 1.0;
  const style = voiceOpts?.style?.trim() || (lang === "zh-CN" ? "story_zh" : "auto");
  const cacheKey = `v2|${lang}|${voice}|${style}|${speed.toFixed(2)}|${text}`;
  const cached = audioBlobCache.get(cacheKey);
  if (cached) {
    audioBlobCache.delete(cacheKey);
    audioBlobCache.set(cacheKey, cached);
    return cached;
  }

  const controller = new AbortController();
  activeFetchAbort = controller;
  try {
    const res = await fetch("/api/speech/tts", {
      method: "POST",
      credentials: "same-origin",
      headers: {
        "Content-Type": "application/json",
        "X-Requested-With": "fetch",
      },
      signal: controller.signal,
      body: JSON.stringify({
        text,
        voice,
        speed,
        style,
      }),
    });
    if (res.status === 401) {
      notifyAuthRequired();
      return null;
    }
    if (res.status === 429) {
      let message = "语音服务限流中，请稍后再试";
      try {
        const body = (await res.json()) as { detail?: unknown };
        if (typeof body.detail === "string" && body.detail) message = body.detail;
      } catch {
        // Non-JSON 429 body; keep the default Chinese message.
      }
      notifyRateLimit(message);
      return null;
    }
    if (!isCurrentEpoch() || res.status !== 200) return null;
    const blob = await res.blob();
    if (!isCurrentEpoch() || blob.size === 0) return null;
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
