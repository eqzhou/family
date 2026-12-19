import { useEffect, useRef, useState } from "react";
import { speakSequence, stopSpeaking } from "../speech/speechBridge";
import type { IllustratedStorybook } from "../types/api";
import {
  buildReadAloudPlan,
  type CuratedNarrationVoice,
  speechSpeedValue,
  type StorybookSpeechMode,
  type StorybookSpeechSpeed,
} from "./storybookUi";

export function useStorybookNarration(
  book: IllustratedStorybook | undefined,
  pageIdx: number,
  onPage: (index: number) => void,
  onFinish: (book: IllustratedStorybook) => void,
) {
  const [mode, setMode] = useState<StorybookSpeechMode>("bilingual");
  const [speed, setSpeed] = useState<StorybookSpeechSpeed>("relaxed");
  const [voice, setVoice] = useState<CuratedNarrationVoice>("marin");
  const [autoPlaying, setAutoPlaying] = useState(false);
  const run = useRef(0);
  const latest = useRef({ book, pageIdx, onPage, voice, speed, mode });
  latest.current = { book, pageIdx, onPage, voice, speed, mode };

  const stop = () => {
    run.current += 1;
    setAutoPlaying(false);
    stopSpeaking();
  };
  useEffect(() => {
    return () => { run.current += 1; stopSpeaking(); };
  }, []);
  useEffect(() => { stop(); }, [book?.id]);

  const speakPage = async (index: number) => {
    const current = latest.current.book;
    const page = current?.pages[index];
    if (!current || !page) return false;
    const token = run.current;
    const completed = await speakSequence(
      buildReadAloudPlan(page.english_text, page.chinese_caption, latest.current.mode)
        .map((segment) => ({
          ...segment,
          voice: latest.current.voice,
          speed: speechSpeedValue(latest.current.speed),
        })),
    );
    if (!completed || token !== run.current || latest.current.book?.id !== current.id) return false;
    if (index === current.pages.length - 1) onFinish(current);
    return true;
  };

  const toggle = async () => {
    if (autoPlaying) { stop(); return; }
    const current = latest.current.book;
    if (!current) return;
    stopSpeaking();
    const token = ++run.current;
    setAutoPlaying(true);
    for (let index = latest.current.pageIdx; index < current.pages.length; index += 1) {
      if (token !== run.current || latest.current.book?.id !== current.id) break;
      latest.current.onPage(index);
      const completed = await speakPage(index);
      if (!completed || token !== run.current) break;
    }
    if (token === run.current) setAutoPlaying(false);
  };

  return {
    mode, speed, voice, autoPlaying, stop,
    changeMode: (value: StorybookSpeechMode) => { stop(); setMode(value); },
    changeSpeed: (value: StorybookSpeechSpeed) => { stop(); setSpeed(value); },
    changeVoice: (value: CuratedNarrationVoice) => { stop(); setVoice(value); },
    toggle: () => void toggle(),
    readCurrent: () => { stop(); void speakPage(latest.current.pageIdx); },
    turnPage: (index: number) => { stop(); latest.current.onPage(index); void speakPage(index); },
  };
}
