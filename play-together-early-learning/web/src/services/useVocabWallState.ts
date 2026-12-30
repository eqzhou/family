import { useEffect, useRef, useState } from "react";
import { saveVocabPractice, type PracticeResult } from "./vocabPractice";
import { getCurrentUserId } from "./userScope";
import { listeningGroup } from "./vocabQuiz";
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
  const [failedWord, setFailedWord] = useState<string | null>(null);
  const [listenNotice, setListenNotice] = useState("");
  const [playing, setPlaying] = useState<{ item: VocabWallItem; index: number; total: number } | null>(null);
  const [nextId, setNextId] = useState<string | null>(null);
  const [finished, setFinished] = useState(0);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [loadError, setLoadError] = useState("");
  const [reloadSeq, setReloadSeq] = useState(0);
  const autoSeqRef = useRef(0);
  const lastTapRef = useRef<{ id: string; at: number }>({ id: "", at: 0 });
  const mountedRef = useRef(true);

  const stopContinuousListen = () => {
    autoSeqRef.current += 1;
    setListenNotice("");
    setPlaying(null);
    setSpeakingId(null);
    stopSpeaking();
  };

  useEffect(() => {
    mountedRef.current = true;
    const pause = () => {
      if (document.hidden) stopContinuousListen();
    };
    document.addEventListener("visibilitychange", pause);
    return () => {
      document.removeEventListener("visibilitychange", pause);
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

  const savePractice = async (
    wordId: string, write: () => Promise<PracticeResult>, wasDueCleared = false,
  ) => {
    try {
      const result = await saveVocabPractice(childId, wordId, write);
      if (mountedRef.current) {
        setFailedWord(previous => previous === wordId ? null : previous);
        setWords(prev => applyMasteryToVocabList(prev, wordId, result.mastery, {
          practicedCount: result.practiced_count, wasDueCleared,
        }));
      }
      return true;
    } catch {
      if (mountedRef.current) setFailedWord(wordId);
      return false;
    }
  };

  const syncWordPractice = (wordId: string) =>
    savePractice(wordId, () => apiClient.practiceVocabWord(childId, wordId));

  const completeMatch = async (items: VocabWallItem[], award: () => void) => {
    const user = getCurrentUserId();
    const saved = await Promise.all(items.map(item => syncWordPractice(item.id)));
    if (saved.length && saved.every(Boolean) && user === getCurrentUserId()) award();
  };

  const handleTapWord = async (item: VocabWallItem) => {
    const now = Date.now();
    if (lastTapRef.current.id === item.id && now - lastTapRef.current.at < 350) return;
    lastTapRef.current = { id: item.id, at: now };
    stopContinuousListen();
    const mySeq = autoSeqRef.current;
    playMarimbaStep(item.practiced_count % 6);
    setSpeakingId(item.id);
    const completed = await speakText(item.word, "en-US").catch(() => false);
    if (mountedRef.current && autoSeqRef.current === mySeq) {
      if (completed) void syncWordPractice(item.id);
      else setListenNotice("声音没播完，点图卡再听一次吧。");
      setSpeakingId((cur) => (cur === item.id ? null : cur));
    }
  };

  const resetListening = () => {
    stopContinuousListen();
    setNextId(null);
    setFinished(0);
  };

  const toggleAutoListen = async (pool: readonly VocabWallItem[]) => {
    stopContinuousListen();
    if (playing || !pool.length) return;
    const token = autoSeqRef.current;
    const { items, followingId } = listeningGroup(pool, nextId);
    const current = () => mountedRef.current && autoSeqRef.current === token;
    setFinished(0);
    for (const [index, item] of items.entries()) {
      if (!current()) return;
      setPlaying({ item, index, total: items.length });
      setSpeakingId(item.id);
      const ok = await speakText(item.word, "en-US").catch(() => false);
      if (!current()) return;
      if (!ok) {
        setListenNotice("声音没播完，点连播再试一次吧。");
        setPlaying(null);
        setSpeakingId(null);
        return;
      }
      void syncWordPractice(item.id);
      setNextId(items[index + 1]?.id ?? followingId);
      if (index < items.length - 1) await new Promise(resolve => window.setTimeout(resolve, 650));
    }
    setPlaying(null);
    setSpeakingId(null);
    setFinished(items.length);
  };

  const handleQuizSolved = async (item: VocabWallItem, firstTry: boolean, attemptNumber: number) => {
    const user = getCurrentUserId();
    const saved = await savePractice(item.id, () => apiClient.recordEnglishLabPractice(childId, {
      skillId: item.id, correct: true, attemptNumber, detailNote: "vocab_wall_quiz",
    }), attemptNumber <= 2);
    if (saved && firstTry && attemptNumber === 1 && user === getCurrentUserId()) onFirstTryStar(item.word);
  };

  const handleQuizWrong = (target: VocabWallItem, picked: VocabWallItem, attemptNumber: number) => {
    void savePractice(target.id, () => apiClient.recordEnglishLabPractice(childId, {
      skillId: target.id, correct: false, attemptNumber, detailNote: `vocab_wall_miss:${picked.word}`,
    }));
  };

  return {
    words,
    loaded,
    listenNotice: listenNotice || (failedWord ? "测验进度暂时没同步，可以继续练习。" : ""),
    playing, nextId, finished, resetListening, completeMatch,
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
