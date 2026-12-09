/**
 * Lightweight zero-latency Web Audio marimba & sparkle sound effects for kids.
 * Never throws if muted or blocked by browser autoplay policy.
 */

let sharedCtx: AudioContext | null = null;

// Warm C-major pentatonic scale frequencies (C5 -> C6)
const PENTATONIC_HZ = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];

function getAudioCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  try {
    const AudioCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return null;
    if (!sharedCtx) {
      sharedCtx = new AudioCtor();
    }
    if (sharedCtx.state !== "running") {
      void sharedCtx.resume().catch(() => undefined);
    }
    return sharedCtx;
  } catch {
    return null;
  }
}

function playTone(
  freq: number,
  durationSec: number,
  delaySec = 0,
  volume = 0.14,
  type: OscillatorType = "sine",
): void {
  const ctx = getAudioCtx();
  if (!ctx) return;
  try {
    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  } catch {
    // Graceful silent no-op if audio hardware unavailable
  }
}

export function playTapPop(): void {
  playTone(620, 0.08, 0, 0.1, "triangle");
}

export function playMarimbaStep(stepIndex: number): void {
  const idx = Math.max(0, stepIndex) % PENTATONIC_HZ.length;
  playTone(PENTATONIC_HZ[idx] ?? 523.25, 0.15, 0, 0.13, "triangle");
}

export function playCoinClink(): void {
  playTone(1318.5, 0.09, 0, 0.09, "sine");
  playTone(1760.0, 0.14, 0.055, 0.08, "sine");
}

export function playSuccessChime(): void {
  playTone(523.25, 0.16, 0, 0.13, "triangle");
  playTone(659.25, 0.16, 0.09, 0.13, "triangle");
  playTone(783.99, 0.24, 0.18, 0.15, "triangle");
  playTone(1046.5, 0.32, 0.27, 0.14, "sine");
}

export function playGentleNudge(): void {
  playTone(349.23, 0.14, 0, 0.1, "sine");
  playTone(293.66, 0.18, 0.1, 0.09, "sine");
}

export function playFanfare(): void {
  const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
  notes.forEach((hz, i) => {
    playTone(hz, i === notes.length - 1 ? 0.45 : 0.16, i * 0.09, 0.14, "triangle");
  });
}

/** Five warm plucks rise as the theater curtains part, with soft shimmering overtones. */
export function playCurtainOpen(): void {
  [261.63, 329.63, 392.0, 523.25, 659.25].forEach((hz, i) => {
    playTone(hz, 0.65, i * 0.12, 0.075, "triangle");
    playTone(hz * 2, 0.45, i * 0.12 + 0.025, 0.022, "sine");
  });
}

/** A gentle F-major to C-major curtain call, crowned with a playful sparkle. */
export function playApplauseChime(): void {
  [349.23, 440.0, 523.25].forEach((hz) => playTone(hz, 0.5, 0, 0.045, "triangle"));
  [261.63, 329.63, 392.0, 523.25].forEach((hz) => {
    playTone(hz, 0.8, 0.38, 0.045, "sine");
  });
  [1046.5, 1318.51, 1567.98, 2093.0].forEach((hz, i) => {
    playTone(hz, 0.3, 0.48 + i * 0.09, 0.035, "sine");
  });
}
