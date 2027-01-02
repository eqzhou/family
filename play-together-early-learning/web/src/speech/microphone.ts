/**
 * Cross-browser (Chrome + iPad/iPhone Safari) microphone recording & backend STT helper.
 * Detects native MediaRecorder MIME type, supports AbortSignal cancellation, and always releases mic tracks.
 */

import { notifyAuthRequired, notifyRateLimit } from "../services/apiClient.ts";

export interface RecordOptions {
  language?: string | null;
  signal?: AbortSignal;
}

export function canUseMicrophone(): boolean {
  return Boolean(
    typeof window !== "undefined" &&
      window.isSecureContext &&
      typeof MediaRecorder !== "undefined" &&
      navigator.mediaDevices &&
      typeof navigator.mediaDevices.getUserMedia === "function",
  );
}

function pickRecorderMimeType(): string | undefined {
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

function extensionForMime(mimeType: string): string {
  const lower = mimeType.toLowerCase();
  if (lower.includes("mp4") || lower.includes("m4a") || lower.includes("aac")) return "mp4";
  if (lower.includes("ogg")) return "ogg";
  if (lower.includes("wav")) return "wav";
  return "webm";
}

export async function captureAndTranscribe(
  durationMs = 2600,
  onBeforeRecord?: () => void,
  options?: RecordOptions,
): Promise<string | null> {
  if (!canUseMicrophone() || options?.signal?.aborted) {
    return null;
  }
  onBeforeRecord?.();

  const signal = options?.signal;
  const language = options && "language" in options ? options.language : "en";
  let stream: MediaStream | null = null;
  let stopTimer: number | null = null;
  let onAbort: (() => void) | null = null;

  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    if (signal?.aborted) {
      return null;
    }

    const chosenMime = pickRecorderMimeType();
    const recorder = chosenMime
      ? new MediaRecorder(stream, { mimeType: chosenMime })
      : new MediaRecorder(stream);
    const chunks: BlobPart[] = [];

    recorder.ondataavailable = (evt) => {
      if (evt.data.size > 0) chunks.push(evt.data);
    };

    const stopped = new Promise<Blob | null>((resolve) => {
      let settled = false;
      const done = (blob: Blob | null) => {
        if (settled) return;
        settled = true;
        resolve(blob);
      };
      recorder.onstop = () => {
        const actualMime =
          recorder.mimeType ||
          chosenMime ||
          (chunks[0] instanceof Blob ? chunks[0].type : "") ||
          "audio/webm";
        done(chunks.length > 0 ? new Blob(chunks, { type: actualMime }) : null);
      };
      recorder.onerror = () => done(null);
    });

    onAbort = () => {
      if (recorder.state !== "inactive") {
        try {
          recorder.stop();
        } catch {
          // Ignore recorder stop race on abort
        }
      }
    };
    signal?.addEventListener("abort", onAbort, { once: true });

    recorder.start();
    await new Promise<void>((resolve) => {
      const abortWait = () => {
        if (stopTimer !== null) {
          window.clearTimeout(stopTimer);
          stopTimer = null;
        }
        resolve();
      };
      signal?.addEventListener("abort", abortWait, { once: true });
      stopTimer = window.setTimeout(() => {
        stopTimer = null;
        signal?.removeEventListener("abort", abortWait);
        resolve();
      }, durationMs);
    });

    if (recorder.state !== "inactive") {
      recorder.stop();
    }

    // Capture has ended. Release the device even if transcription is slow.
    stream.getTracks().forEach(track => track.stop());
    stream = null;
    if (signal?.aborted) return null;

    const blob = await stopped;
    if (!blob || blob.size === 0 || signal?.aborted) {
      return null;
    }

    const ext = extensionForMime(blob.type);
    const form = new FormData();
    form.append("audio", blob, `child_voice.${ext}`);
    if (language) {
      form.append("language", language);
    }

    const res = await fetch("/api/speech/stt", {
      method: "POST",
      credentials: "same-origin",
      body: form,
      signal,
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
        // Non-JSON 429 body; keep the default Chinese message.
      }
      notifyRateLimit(message);
      return null;
    }
    if (!res.ok) return null;
    const data = (await res.json()) as { text: string; fallback_required: boolean };
    return data.text.trim() || null;
  } catch {
    return null;
  } finally {
    if (stopTimer !== null) {
      window.clearTimeout(stopTimer);
    }
    if (onAbort) {
      signal?.removeEventListener("abort", onAbort);
    }
    if (stream) {
      stream.getTracks().forEach((t) => t.stop());
    }
  }
}
