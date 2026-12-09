/**
 * Browser microphone recording & backend STT transcription helper.
 */

export function canUseMicrophone(): boolean {
  return Boolean(
    typeof window !== "undefined" &&
      window.isSecureContext &&
      navigator.mediaDevices &&
      typeof navigator.mediaDevices.getUserMedia === "function",
  );
}

export async function captureAndTranscribe(
  durationMs = 2600,
  onBeforeRecord?: () => void,
): Promise<string | null> {
  if (!canUseMicrophone()) {
    return null;
  }
  onBeforeRecord?.();
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const recorder = new MediaRecorder(stream);
    const chunks: BlobPart[] = [];

    recorder.ondataavailable = (evt) => {
      if (evt.data.size > 0) chunks.push(evt.data);
    };

    const stopped = new Promise<Blob>((resolve) => {
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        resolve(new Blob(chunks, { type: "audio/webm" }));
      };
    });

    recorder.start();
    await new Promise((r) => setTimeout(r, durationMs));
    if (recorder.state !== "inactive") {
      recorder.stop();
    }

    const blob = await stopped;
    const form = new FormData();
    form.append("audio", blob, "child_voice.webm");
    form.append("language", "en");

    const res = await fetch("/api/speech/stt", { method: "POST", body: form });
    if (!res.ok) return null;
    const data = (await res.json()) as { text: string; fallback_required: boolean };
    return data.text.trim() || null;
  } catch {
    return null;
  }
}
