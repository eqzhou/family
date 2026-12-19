/**
 * Tap-to-start / tap-to-stop audio recorder returning both the recorded Blob
 * (for in-session playback in Theater Curtain Call) and STT transcript.
 */

import { notifyAuthRequired, notifyRateLimit } from "../services/apiClient";
import { canUseMicrophone } from "./microphone";

export interface ManualRecordingSession {
  stop: () => Promise<Blob | null>;
  cancel: () => void;
}

function pickMimeType(): string | undefined {
  if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") {
    return undefined;
  }
  const preferred = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4;codecs=mp4a.40.2",
    "audio/mp4",
    "audio/ogg;codecs=opus",
  ];
  return preferred.find((m) => MediaRecorder.isTypeSupported(m));
}

function extFromMime(mimeType: string): string {
  const lower = mimeType.toLowerCase();
  if (lower.includes("mp4") || lower.includes("m4a") || lower.includes("aac")) return "mp4";
  if (lower.includes("ogg")) return "ogg";
  if (lower.includes("wav")) return "wav";
  return "webm";
}

export async function startManualRecording(
  options: {
    maxDurationMs?: number;
    onBeforeRecord?: () => void;
    onAutoStop?: (blob: Blob | null) => void;
  } = {},
): Promise<ManualRecordingSession | null> {
  if (!canUseMicrophone()) return null;
  options.onBeforeRecord?.();
  const maxDurationMs = options.maxDurationMs ?? 6000;
  let stream: MediaStream | null = null;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch {
    return null;
  }
  const chosenMime = pickMimeType();
  let recorder: MediaRecorder;
  try {
    recorder = chosenMime
      ? new MediaRecorder(stream, { mimeType: chosenMime })
      : new MediaRecorder(stream);
  } catch {
    stream.getTracks().forEach((t) => t.stop());
    stream = null;
    return null;
  }
  const chunks: BlobPart[] = [];
  let finished = false;
  let cancelled = false;
  let autoTimer: number | null = null;
  let resolveStop: ((blob: Blob | null) => void) | null = null;
  const stopPromise = new Promise<Blob | null>((resolve) => {
    resolveStop = resolve;
  });

  const cleanupTracks = () => {
    if (autoTimer !== null) {
      window.clearTimeout(autoTimer);
      autoTimer = null;
    }
    if (stream) {
      stream.getTracks().forEach((t) => t.stop());
      stream = null;
    }
  };

  const finalize = (blob: Blob | null) => {
    if (finished) return;
    finished = true;
    cleanupTracks();
    resolveStop?.(cancelled ? null : blob);
  };

  recorder.ondataavailable = (evt) => {
    if (evt.data.size > 0) chunks.push(evt.data);
  };
  recorder.onstop = () => {
    const mime =
      recorder.mimeType ||
      chosenMime ||
      (chunks[0] instanceof Blob ? chunks[0].type : "") ||
      "audio/webm";
    finalize(chunks.length > 0 ? new Blob(chunks, { type: mime }) : null);
  };
  recorder.onerror = () => finalize(null);

  try {
    recorder.start();
  } catch {
    finalize(null);
    return null;
  }
  autoTimer = window.setTimeout(() => {
    autoTimer = null;
    if (recorder.state !== "inactive") {
      try {
        recorder.stop();
      } catch {
        finalize(null);
      }
    }
    void stopPromise.then((blob) => {
      if (!cancelled) options.onAutoStop?.(blob);
    });
  }, maxDurationMs);

  return {
    stop: () => {
      if (autoTimer !== null) {
        window.clearTimeout(autoTimer);
        autoTimer = null;
      }
      if (recorder.state !== "inactive") {
        try {
          recorder.stop();
        } catch {
          finalize(null);
        }
      }
      return stopPromise;
    },
    cancel: () => {
      cancelled = true;
      if (autoTimer !== null) {
        window.clearTimeout(autoTimer);
        autoTimer = null;
      }
      if (recorder.state !== "inactive") {
        try {
          recorder.stop();
        } catch {
          finalize(null);
        }
      } else {
        finalize(null);
      }
    },
  };
}

export async function transcribeAudioBlob(
  blob: Blob,
  language = "en",
): Promise<string | null> {
  if (blob.size === 0) return null;
  try {
    const form = new FormData();
    form.append("audio", blob, `child_voice.${extFromMime(blob.type)}`);
    form.append("language", language);
    const res = await fetch("/api/speech/stt", {
      method: "POST",
      credentials: "same-origin",
      body: form,
      headers: { "X-Requested-With": "fetch" },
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
        // Non-JSON 429 body; keep default Chinese message.
      }
      notifyRateLimit(message);
      return null;
    }
    if (!res.ok) return null;
    const data = (await res.json()) as { text?: string };
    return data.text?.trim() || null;
  } catch {
    return null;
  }
}

export interface PlaybackHandle {
  promise: Promise<boolean>;
  stop: () => void;
}

export function playRecordedBlobWithHandle(blobUrl: string): PlaybackHandle {
  if (typeof Audio === "undefined") {
    return { promise: Promise.resolve(false), stop: () => undefined };
  }
  const audio = new Audio(blobUrl);
  let settled = false;
  let resolveFn: ((ok: boolean) => void) | null = null;
  const done = (ok: boolean) => {
    if (settled) return;
    settled = true;
    resolveFn?.(ok);
  };
  const promise = new Promise<boolean>((resolve) => {
    resolveFn = resolve;
    audio.onended = () => done(true);
    audio.onerror = () => done(false);
    audio.play().catch(() => done(false));
  });
  return {
    promise,
    stop: () => {
      try {
        audio.pause();
        audio.currentTime = 0;
      } catch {
        // Ignore stopped media element errors.
      }
      done(false);
    },
  };
}

export function playRecordedBlob(blobUrl: string): Promise<boolean> {
  return playRecordedBlobWithHandle(blobUrl).promise;
}
