import type { BedtimeLanguageMode, BedtimePlaylistItem, IllustratedStoryPage } from "../types/api";

export type BedtimeAmbienceMode = "off" | "musicbox" | "rain" | "waves" | "forest" | "lullaby";
export type BedtimeVoiceId = "marin" | "coral" | "sage" | "fable";

export const BEDTIME_VOICES: ReadonlyArray<{ id: BedtimeVoiceId; label: string }> = [
  { id: "marin", label: "温柔姐姐" },
  { id: "coral", label: "暖心妈妈" },
  { id: "sage", label: "舒缓老师" },
  { id: "fable", label: "轻语爸爸" },
];

export const BEDTIME_AMBIENCE_OPTIONS: ReadonlyArray<{
  id: Exclude<BedtimeAmbienceMode, "off">;
  label: string;
  emoji: string;
}> = [
  { id: "musicbox", label: "八音盒", emoji: "🎵" },
  { id: "rain", label: "窗外细雨", emoji: "🌧️" },
  { id: "waves", label: "轻柔海浪", emoji: "🌊" },
  { id: "forest", label: "夏夜林风", emoji: "🍃" },
  { id: "lullaby", label: "摇篮和弦", emoji: "🎹" },
];

export interface BedtimeSpeechSegment {
  text: string;
  lang: "en-US" | "zh-CN";
  style: string;
  speed: number;
  voice?: string;
  volume?: number;
}

export interface PlaylistCursor {
  itemIndex: number;
  pageIndex: number;
}

export function formatSleepCountdown(secondsLeft: number): string {
  const safe = Math.max(0, Math.floor(secondsLeft));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export const BEDTIME_PAGE_PAUSE_MS = 1500;

export function buildBedtimeIntroSegment(
  item: Pick<BedtimePlaylistItem, "wind_down_intro_zh">,
  opts?: { voice?: string; speed?: number; volume?: number },
): BedtimeSpeechSegment | null {
  const text = item.wind_down_intro_zh.trim();
  if (!text) return null;
  return {
    text,
    lang: "zh-CN",
    style: "story_zh",
    speed: opts?.speed ?? 0.8,
    ...(opts?.voice ? { voice: opts.voice } : {}),
    ...(opts?.volume !== undefined ? { volume: opts.volume } : {}),
  };
}

export function buildBedtimeOutroSegment(
  item: Pick<BedtimePlaylistItem, "goodnight_outro_zh">,
  opts?: { voice?: string; speed?: number; volume?: number },
): BedtimeSpeechSegment | null {
  const text = item.goodnight_outro_zh.trim();
  if (!text) return null;
  return {
    text,
    lang: "zh-CN",
    style: "story_zh",
    speed: opts?.speed ?? 0.8,
    ...(opts?.voice ? { voice: opts.voice } : {}),
    ...(opts?.volume !== undefined ? { volume: opts.volume } : {}),
  };
}

export function waitBedtimePause(ms: number, isCancelled: () => boolean): Promise<boolean> {
  if (ms <= 0 || isCancelled()) return Promise.resolve(!isCancelled());
  return new Promise((resolve) => {
    const start = Date.now();
    const tick = () => {
      if (isCancelled()) {
        resolve(false);
        return;
      }
      if (Date.now() - start >= ms) {
        resolve(true);
        return;
      }
      window.setTimeout(tick, 100);
    };
    window.setTimeout(tick, Math.min(100, ms));
  });
}

export function buildBedtimePageSegments(
  page: Pick<IllustratedStoryPage, "english_text" | "chinese_caption">,
  languageMode: BedtimeLanguageMode,
  opts?: { voice?: string; speed?: number; volume?: number },
): BedtimeSpeechSegment[] {
  const segments: BedtimeSpeechSegment[] = [];
  const zh = page.chinese_caption.trim();
  const en = page.english_text.trim();
  const speed = opts?.speed ?? 0.8;
  const extras = {
    ...(opts?.voice ? { voice: opts.voice } : {}),
    ...(opts?.volume !== undefined ? { volume: opts.volume } : {}),
  };
  if ((languageMode === "zh" || languageMode === "bilingual") && zh) {
    segments.push({ text: zh, lang: "zh-CN", style: "story_zh", speed, ...extras });
  }
  if ((languageMode === "en" || languageMode === "bilingual") && en) {
    segments.push({ text: en, lang: "en-US", style: "theater_bedtime", speed, ...extras });
  }
  return segments;
}

export function computeNextTrackCursor(
  items: readonly Pick<BedtimePlaylistItem, "page_count">[],
  itemIndex: number,
  pageIndex: number,
  repeatSingle = false,
): PlaylistCursor | null {
  const current = items[itemIndex];
  if (!current) return null;
  if (pageIndex + 1 < current.page_count) return { itemIndex, pageIndex: pageIndex + 1 };
  if (repeatSingle) return { itemIndex, pageIndex: 0 };
  for (let nextItem = itemIndex + 1; nextItem < items.length; nextItem += 1) {
    if (items[nextItem].page_count > 0) return { itemIndex: nextItem, pageIndex: 0 };
  }
  return null;
}

const PENTATONIC_FREQS = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 392.0, 329.63];
const LULLABY_CHORDS: ReadonlyArray<ReadonlyArray<number>> = [
  [261.63, 329.63, 392.0],
  [220.0, 261.63, 329.63],
  [174.61, 220.0, 261.63],
  [196.0, 246.94, 293.66],
];

export interface BedtimeLullabyPlayer {
  start: (mode: BedtimeAmbienceMode, volume?: number) => void;
  setVolume: (volume: number) => void;
  stop: () => void;
  fadeOutAndStop: (seconds?: number) => void;
}

function baseGainFor(mode: BedtimeAmbienceMode): number {
  if (mode === "rain" || mode === "waves" || mode === "forest") return 0.1;
  return 0.16;
}

export function createBedtimeLullabyPlayer(): BedtimeLullabyPlayer {
  let ctx: AudioContext | null = null;
  let masterGain: GainNode | null = null;
  let intervalId: number | null = null;
  let noiseSource: AudioBufferSourceNode | null = null;
  let currentMode: BedtimeAmbienceMode = "off";
  let userVolume = 0.65;
  let step = 0;
  let fadeTimer: number | null = null;

  const cancelFade = () => {
    if (fadeTimer !== null) window.clearTimeout(fadeTimer);
    fadeTimer = null;
  };

  const stopImmediate = () => {
    cancelFade();
    if (intervalId !== null) {
      window.clearInterval(intervalId);
      intervalId = null;
    }
    if (noiseSource) {
      try {
        noiseSource.stop();
      } catch {
        // Already stopped
      }
      noiseSource = null;
    }
    if (ctx) {
      void ctx.close().catch(() => undefined);
      ctx = null;
      masterGain = null;
    }
  };

  const playTone = (audioCtx: AudioContext, dest: GainNode, freq: number, dur = 2.4, amp = 0.14) => {
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const noteGain = audioCtx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, now);
    noteGain.gain.setValueAtTime(0.0001, now);
    noteGain.gain.exponentialRampToValueAtTime(amp, now + 0.15);
    noteGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(noteGain);
    noteGain.connect(dest);
    osc.start(now);
    osc.stop(now + dur + 0.1);
  };

  return {
    start(mode: BedtimeAmbienceMode, volume?: number) {
      if (volume !== undefined) userVolume = Math.max(0, Math.min(1, volume));
      currentMode = mode;
      stopImmediate();
      if (mode === "off" || typeof window === "undefined") return;
      const AudioCtor = window.AudioContext;
      if (!AudioCtor) return;

      const audioCtx = new AudioCtor();
      const gain = audioCtx.createGain();
      gain.gain.setValueAtTime(baseGainFor(mode) * userVolume, audioCtx.currentTime);
      gain.connect(audioCtx.destination);
      ctx = audioCtx;
      masterGain = gain;

      if (mode === "musicbox") {
        step = 0;
        playTone(audioCtx, gain, PENTATONIC_FREQS[0]);
        intervalId = window.setInterval(() => {
          if (!ctx || !masterGain) return;
          step = (step + 1) % PENTATONIC_FREQS.length;
          playTone(ctx, masterGain, PENTATONIC_FREQS[step]);
        }, 1900);
        return;
      }
      if (mode === "lullaby") {
        step = 0;
        const playChord = () => {
          if (!ctx || !masterGain) return;
          for (const freq of LULLABY_CHORDS[step % LULLABY_CHORDS.length]) {
            playTone(ctx, masterGain, freq, 3.8, 0.08);
          }
          step += 1;
        };
        playChord();
        intervalId = window.setInterval(playChord, 3800);
        return;
      }

      const length = audioCtx.sampleRate * 4;
      const buffer = audioCtx.createBuffer(1, length, audioCtx.sampleRate);
      const data = buffer.getChannelData(0);
      let b0 = 0; let b1 = 0; let b2 = 0;
      for (let i = 0; i < length; i += 1) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99765 * b0 + white * 0.099046;
        b1 = 0.963 * b1 + white * 0.2965164;
        b2 = 0.57 * b2 + white * 1.0526913;
        const waveEnv =
          mode === "waves" ? 0.55 + 0.45 * Math.sin((i / length) * Math.PI * 2) :
            mode === "forest" ? 0.72 + 0.28 * Math.sin((i / length) * Math.PI * 4) : 1;
        data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.055 * waveEnv;
      }
      const src = audioCtx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      const filter = audioCtx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(mode === "forest" ? 720 : mode === "waves" ? 380 : 520, audioCtx.currentTime);
      src.connect(filter);
      filter.connect(gain);
      src.start();
      noiseSource = src;
    },

    setVolume(volume: number) {
      userVolume = Math.max(0, Math.min(1, volume));
      if (ctx && masterGain) {
        masterGain.gain.setValueAtTime(baseGainFor(currentMode) * userVolume, ctx.currentTime);
      }
    },

    stop() {
      stopImmediate();
    },

    fadeOutAndStop(seconds = 2.0) {
      if (!ctx || !masterGain) {
        stopImmediate();
        return;
      }
      const now = ctx.currentTime;
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setValueAtTime(Math.max(0.0001, masterGain.gain.value), now);
      masterGain.gain.exponentialRampToValueAtTime(0.0001, now + Math.max(0.2, seconds));
      cancelFade();
      fadeTimer = window.setTimeout(stopImmediate, Math.round(seconds * 1000) + 120);
    },
  };
}
