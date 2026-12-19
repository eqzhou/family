import { useEffect, useRef, useState } from "react";
import { apiClient } from "./apiClient";
import { speakText, stopSpeaking } from "../speech/speechBridge";
import { playMarimbaStep } from "../speech/soundEffects";
import { applyMasteryToVocabList } from "./vocabWallFilter";
import type { VocabWallItem } from "../types/api";

export function useVocabWallState(
  childId: string,
  onFirstTryStar: (word: string) => void,
) {
  const [words, setWords] = useState<VocabWallItem[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [listenNotice, setListenNotice] = useState("");
  const [autoPlaying, setAutoPlaying] = useState(false);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [loadError, setLoadError] = useState("");
  const [reloadSeq, setReloadSeq] = useState(0);
  const autoSeqRef = useRef(0);
  const lastTapRef = useRef<{ id: string; at: number }>({ id: "", at: 0 });
  const mountedRef = useRef(true);

  const stopContinuousListen = () => {
    autoSeqRef.current += 1;
    setListenNotice("");
    setAutoPlaying(false);
    setSpeakingId(null);
    stopSpeaking();
  };

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      autoSeqRef.current += 1;
      stopSpeaking();
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoadError("");
    setLoaded(false);
    apiClient
      .getVocabWall(childId)
      .then((res) => {
        if (cancelled) return;
        setWords(res.words);
        setLoaded(true);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : "词典加载失败，请重试");
        }
      });
    return () => {
      cancelled = true;
      stopSpeaking();
    };
  }, [childId, reloadSeq]);

  const syncWordPractice = (wordId: string) => {
    void apiClient
      .practiceVocabWord(childId, wordId)
      .then((res) => {
        if (!mountedRef.current) return;
        setWords((prev) =>
          applyMasteryToVocabList(prev, wordId, res.mastery, {
            practicedCount: res.practiced_count,
          }),
        );
      })
      .catch(() => {
        if (mountedRef.current) setListenNotice("练习记录暂时没同步，可以继续听。");
      });
  };

  const handleTapWord = async (item: VocabWallItem) => {
    const now = Date.now();
    if (lastTapRef.current.id === item.id && now - lastTapRef.current.at < 350) return;
    lastTapRef.current = { id: item.id, at: now };
    stopContinuousListen();
    const mySeq = autoSeqRef.current;
    playMarimbaStep(item.practiced_count % 6);
    setSpeakingId(item.id);
    const completed = await speakText(item.word, "en-US");
    if (mountedRef.current && autoSeqRef.current === mySeq) {
      if (completed) syncWordPractice(item.id);
      else setListenNotice("声音没播完，点图卡再听一次吧。");
      setSpeakingId((cur) => (cur === item.id ? null : cur));
    }
  };

  const toggleAutoListen = async (items: readonly VocabWallItem[]) => {
    if (autoPlaying) {
      stopContinuousListen();
      return;
    }
    if (items.length === 0) return;
    stopContinuousListen();
    const token = autoSeqRef.current;
    setAutoPlaying(true);
    for (const item of items) {
      if (!mountedRef.current || autoSeqRef.current !== token) break;
      setSpeakingId(item.id);
      const ok = await speakText(item.word, "en-US");
      if (!mountedRef.current || autoSeqRef.current !== token) break;
      if (!ok) {
        setListenNotice("连播已暂停，点图卡可以再听一次。");
        break;
      }
      syncWordPractice(item.id);
    }
    if (mountedRef.current && autoSeqRef.current === token) {
      setAutoPlaying(false);
      setSpeakingId(null);
    }
  };

  const handleQuizSolved = (item: VocabWallItem, firstTry: boolean, attemptNumber: number) => {
    void apiClient
      .recordEnglishLabPractice(childId, {
        skillId: item.id,
        correct: true,
        attemptNumber,
        detailNote: "vocab_wall_quiz",
      })
      .then((res) => {
        if (!mountedRef.current) return;
        setWords((prev) =>
          applyMasteryToVocabList(prev, item.id, res.mastery, {
            wasDueCleared: attemptNumber <= 2,
          }),
        );
      })
      .catch(() => {
        if (mountedRef.current) setListenNotice("测验进度暂时没同步，请稍后再试。");
      });
    if (firstTry) onFirstTryStar(item.word);
  };

  const handleQuizWrong = (target: VocabWallItem, picked: VocabWallItem, attemptNumber: number) => {
    void apiClient
      .recordEnglishLabPractice(childId, {
        skillId: target.id,
        correct: false,
        attemptNumber,
        detailNote: `vocab_wall_miss:${picked.word}`,
      })
      .then((res) => {
        if (!mountedRef.current) return;
        setWords((prev) => applyMasteryToVocabList(prev, target.id, res.mastery));
      })
      .catch(() => {
        if (mountedRef.current) setListenNotice("练习记录暂时没同步，可以继续听。");
      });
  };

  return {
    words,
    loaded,
    listenNotice,
    autoPlaying,
    speakingId,
    loadError,
    retryLoad: () => setReloadSeq((n) => n + 1),
    stopContinuousListen,
    handleTapWord,
    toggleAutoListen,
    handleQuizSolved,
    handleQuizWrong,
  };
}
