import assert from "node:assert/strict";
import test from "node:test";
import { captureAndTranscribe } from "../src/speech/microphone.ts";

test("release the microphone before uploading, and never upload a cancelled recording", async (t) => {
  let stops = 0;
  const uploads = [];
  const stream = { getTracks: () => [{ stop: () => stops++ }] };
  class Recorder {
    state = "inactive";
    start() { this.state = "recording"; }
    stop() {
      this.state = "inactive";
      this.ondataavailable({ data: new Blob(["sample"]) });
      this.onstop();
    }
  }
  const globals = {
    window: { isSecureContext: true, setTimeout, clearTimeout },
    navigator: { mediaDevices: { getUserMedia: async () => stream } },
    MediaRecorder: Recorder,
    fetch: async () => {
      uploads.push(stops);
      return Response.json({ text: "cat", fallback_required: false });
    },
  };
  for (const [key, value] of Object.entries(globals)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true });
    t.after(() => {
      if (original) Object.defineProperty(globalThis, key, original);
      else delete globalThis[key];
    });
  }

  assert.equal(await captureAndTranscribe(1), "cat");
  assert.deepEqual(uploads, [1]);
  assert.equal(stops, 1);

  const controller = new AbortController();
  const recording = captureAndTranscribe(500, undefined, { signal: controller.signal });
  await Promise.resolve();
  controller.abort();
  assert.equal(await recording, null);
  assert.equal(stops, 2);
  assert.deepEqual(uploads, [1]);
});
