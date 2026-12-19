import { useCallback, useRef, useState } from "react";
import {
  BEDTIME_PAGE_PAUSE_MS,
  type BedtimeAmbienceMode,
  type BedtimeVoiceId,
  buildBedtimeIntroSegment,
  buildBedtimeOutroSegment,
  buildBedtimePageSegments,
  computeNextTrackCursor,
  createBedtimeLullabyPlayer,
  waitBedtimePause,
} from "../services/bedtimeAudio";
import { fadeOutAndStopSpeech, speakSequence, stopSpeaking } from "../speech/speechBridge";
import type { BedtimeLanguageMode, BedtimePlaylistItem, ParentVoicePlayMode } from "../types/api";

interface Args {
  items: BedtimePlaylistItem[];
  languageMode: BedtimeLanguageMode;
  voice: BedtimeVoiceId;
  speechSpeed: number;
  voiceVolume: number;
  ambience: BedtimeAmbienceMode;
  ambientVolume: number;
  keepAmbienceAfterEnd: boolean;
  repeatSingle: boolean;
  parentVoiceUrl: string;
  playParentVoiceMode: ParentVoicePlayMode;
  sleepMinutes: number;
  itemIdx: number;
  pageIdx: number;
  setItemIdx: (idx: number) => void;
  setPageIdx: (idx: number) => void;
  startTimer: (seconds: number) => void;
  choosePosition: () => void;
  finishBook: (book: BedtimePlaylistItem["book"]) => void;
}

function playParentClip(url: string, volume: number, isCancelled: () => boolean): Promise<boolean> {
  if (!url || typeof Audio === "undefined" || isCancelled()) return Promise.resolve(!isCancelled());
  return new Promise((resolve) => {
    const audio = new Audio(url);
    audio.volume = Math.max(0, Math.min(1, volume));
    let done = false;
    const finish = (ok: boolean) => {
      if (done) return;
      done = true;
      resolve(ok && !isCancelled());
    };
    const timer = window.setInterval(() => {
      if (isCancelled()) {
        window.clearInterval(timer);
        try { audio.pause(); } catch { /* ignore */ }
        finish(false);
      }
    }, 150);
    audio.onended = () => { window.clearInterval(timer); finish(true); };
    audio.onerror = () => { window.clearInterval(timer); finish(true); };
    audio.play().catch(() => { window.clearInterval(timer); finish(true); });
  });
}

export function useBedtimePlayback(args: Args) {
  const [playing, setPlaying] = useState(false);
  const runTokenRef = useRef(0);
  const lullabyRef = useRef(createBedtimeLullabyPlayer());
  const latestRef = useRef(args);
  latestRef.current = args;

  const stopPlayback = useCallback((fadeSeconds = 0, forceStopAmbience = true) => {
    runTokenRef.current += 1;
    setPlaying(false);
    latestRef.current.startTimer(0);
    if (fadeSeconds > 0) {
      fadeOutAndStopSpeech(fadeSeconds);
      if (forceStopAmbience || !latestRef.current.keepAmbienceAfterEnd) {
        lullabyRef.current.fadeOutAndStop(fadeSeconds);
      }
    } else {
      stopSpeaking();
      if (forceStopAmbience) lullabyRef.current.stop();
    }
  }, []);

  const dispose = useCallback(() => {
    runTokenRef.current += 1;
    stopSpeaking();
    lullabyRef.current.stop();
  }, []);

  const setAmbiencePlayer = useCallback((mode: BedtimeAmbienceMode, volume?: number) => {
    if (mode === "off") lullabyRef.current.stop();
    else lullabyRef.current.start(mode, volume ?? latestRef.current.ambientVolume);
  }, []);

  const setAmbienceVolume = useCallback((volume: number) => {
    lullabyRef.current.setVolume(volume);
  }, []);

  const startContinuousPlay = useCallback(async (startItem?: number, startPage?: number) => {
    const cur = latestRef.current;
    const itemIndex = startItem ?? cur.itemIdx;
    const pageIndex = startPage ?? cur.pageIdx;
    if (!cur.items[itemIndex]) return;
    stopSpeaking();
    const token = ++runTokenRef.current;
    const isCancelled = () => token !== runTokenRef.current;
    setPlaying(true);
    cur.choosePosition();
    cur.startTimer(cur.sleepMinutes * 60);
    if (cur.ambience !== "off") lullabyRef.current.start(cur.ambience, cur.ambientVolume);

    let cursor: { itemIndex: number; pageIndex: number } | null = { itemIndex, pageIndex };
    let spokenIntroFor: string | null = null;
    while (cursor && !isCancelled()) {
      const state = latestRef.current;
      const currentItem = state.items[cursor.itemIndex];
      const page = currentItem?.book.pages[cursor.pageIndex];
      if (!currentItem || !page) break;
      state.setItemIdx(cursor.itemIndex);
      state.setPageIdx(cursor.pageIndex);
      const speechOpts = { voice: state.voice, speed: state.speechSpeed, volume: state.voiceVolume };

      if (cursor.pageIndex === 0 && spokenIntroFor !== currentItem.book.id) {
        spokenIntroFor = currentItem.book.id;
        if (state.parentVoiceUrl && (state.playParentVoiceMode === "before" || state.playParentVoiceMode === "both")) {
          if (!(await playParentClip(state.parentVoiceUrl, state.voiceVolume, isCancelled))) break;
          if (!(await waitBedtimePause(600, isCancelled))) break;
        }
        const intro = buildBedtimeIntroSegment(currentItem, speechOpts);
        if (intro) {
          if (!(await speakSequence([intro])) || isCancelled()) break;
          if (!(await waitBedtimePause(600, isCancelled))) break;
        }
      }

      const segments = buildBedtimePageSegments(page, state.languageMode, speechOpts);
      if (segments.length > 0 && (!(await speakSequence(segments)) || isCancelled())) break;

      if (cursor.pageIndex === currentItem.book.pages.length - 1) {
        const outro = buildBedtimeOutroSegment(currentItem, speechOpts);
        if (outro) {
          if (!(await waitBedtimePause(800, isCancelled))) break;
          if (!(await speakSequence([outro])) || isCancelled()) break;
        }
        if (state.parentVoiceUrl && (state.playParentVoiceMode === "after" || state.playParentVoiceMode === "both")) {
          if (!(await waitBedtimePause(600, isCancelled))) break;
          if (!(await playParentClip(state.parentVoiceUrl, state.voiceVolume, isCancelled))) break;
        }
        state.finishBook(currentItem.book);
        if (state.repeatSingle) spokenIntroFor = null;
      }

      const nextCursor = computeNextTrackCursor(
        latestRef.current.items,
        cursor.itemIndex,
        cursor.pageIndex,
        latestRef.current.repeatSingle,
      );
      if (!nextCursor) break;
      if (!(await waitBedtimePause(BEDTIME_PAGE_PAUSE_MS, isCancelled))) break;
      cursor = nextCursor;
    }

    if (!isCancelled()) {
      setPlaying(false);
      latestRef.current.startTimer(0);
      if (!latestRef.current.keepAmbienceAfterEnd) lullabyRef.current.fadeOutAndStop(2.0);
    }
  }, []);

  return { playing, stopPlayback, dispose, setAmbiencePlayer, setAmbienceVolume, startContinuousPlay };
}
