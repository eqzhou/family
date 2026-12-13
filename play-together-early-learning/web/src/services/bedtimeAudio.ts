import type { BedtimeLanguageMode, BedtimePlaylistItem, IllustratedStoryPage } from "../types/api";

export type BedtimeAmbienceMode = "off" | "musicbox" | "rain";

export interface BedtimeSpeechSegment {
  text: string;
  lang: "en-US" | "zh-CN";
  style: string;
  speed: number;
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

export function buildBedtimePageSegments(
  page: Pick<IllustratedStoryPage, "english_text" | "chinese_caption">,
  languageMode: BedtimeLanguageMode,
): BedtimeSpeechSegment[] {
  const segments: BedtimeSpeechSegment[] = [];
  const zh = page.chinese_caption.trim();
  const en = page.english_text.trim();

  if ((languageMode === "zh" || languageMode === "bilingual") && zh) {
    segments.push({ text: zh, lang: "zh-CN", style: "story_zh", speed: 0.8 });
  }
  if ((languageMode === "en" || languageMode === "bilingual") && en) {
    segments.push({ text: en, lang: "en-US", style: "theater_bedtime", speed: 0.8 });
  }
  return segments;
}

export function computeNextTrackCursor(
  items: readonly Pick<BedtimePlaylistItem, "page_count">[],
  itemIndex: number,
  pageIndex: number,
): PlaylistCursor | null {
  const current = items[itemIndex];
  if (!current) return null;
  if (pageIndex + 1 < current.page_count) {
    return { itemIndex, pageIndex: pageIndex + 1 };
  }
  for (let nextItem = itemIndex + 1; nextItem < items.length; nextItem += 1) {
    if (items[nextItem].page_count > 0) {
      return { itemIndex: nextItem, pageIndex: 0 };
    }
  }
  return null;
}

const PENTATONIC_FREQS = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 392.0, 329.63];

export interface BedtimeLullabyPlayer {
  start: (mode: BedtimeAmbienceMode) => void;
  stop: () => void;
  fadeOutAndStop: (seconds?: number) => void;
}

export function createBedtimeLullabyPlayer(): BedtimeLullabyPlayer {
  let ctx: AudioContext | null = null;
  let masterGain: GainNode | null = null;
  let intervalId: number | null = null;
  let noiseSource: AudioBufferSourceNode | null = null;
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

  const playChimeNote = (audioCtx: AudioContext, dest: GainNode, freq: number) => {
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const noteGain = audioCtx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, now);
    noteGain.gain.setValueAtTime(0.0001, now);
    noteGain.gain.exponentialRampToValueAtTime(0.14, now + 0.08);
    noteGain.gain.exponentialRampToValueAtTime(0.0001, now + 2.4);
    osc.connect(noteGain);
    noteGain.connect(dest);
    osc.start(now);
    osc.stop(now + 2.5);
  };

  return {
    start(mode: BedtimeAmbienceMode) {
      stopImmediate();
      if (mode === "off" || typeof window === "undefined") return;
      const AudioCtor = window.AudioContext;
      if (!AudioCtor) return;

      const audioCtx = new AudioCtor();
      const gain = audioCtx.createGain();
      gain.gain.setValueAtTime(mode === "rain" ? 0.06 : 0.12, audioCtx.currentTime);
      gain.connect(audioCtx.destination);
      ctx = audioCtx;
      masterGain = gain;

      if (mode === "musicbox") {
        step = 0;
        playChimeNote(audioCtx, gain, PENTATONIC_FREQS[0]);
        intervalId = window.setInterval(() => {
          if (!ctx || !masterGain) return;
          step = (step + 1) % PENTATONIC_FREQS.length;
          playChimeNote(ctx, masterGain, PENTATONIC_FREQS[step]);
        }, 1900);
        return;
      }

      // Soft warm rain ambience using low-pass filtered pink noise
      const length = audioCtx.sampleRate * 3;
      const buffer = audioCtx.createBuffer(1, length, audioCtx.sampleRate);
      const data = buffer.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < length; i += 1) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99765 * b0 + white * 0.099046;
        b1 = 0.963 * b1 + white * 0.2965164;
        b2 = 0.57 * b2 + white * 1.0526913;
        data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.04;
      }
      const src = audioCtx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      const filter = audioCtx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(520, audioCtx.currentTime);
      src.connect(filter);
      filter.connect(gain);
      src.start();
      noiseSource = src;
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
