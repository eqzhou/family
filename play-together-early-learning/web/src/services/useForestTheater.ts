import { useEffect, useRef, useState } from "react";
import { apiClient } from "./apiClient";
import { getCurrentUserId, subscribeCurrentUserId } from "./userScope.ts";
import {
  recordAndTranscribe,
  speakSequence,
  speakText,
  stopSpeaking,
  subscribeSpeaking,
} from "../speech/speechBridge";
import {
  playApplauseChime,
  playCurtainOpen,
  playSuccessChime,
  playTapPop,
} from "../speech/soundEffects";
import type { ChildProfile, RoleplayScenario } from "../types/api";
import type { TheaterReplayLine } from "../visualizers/theater/TheaterCurtainCall";
import type { TheaterExchangeEntry } from "../visualizers/theater/TheaterReplyDock";

function readCompletedShows(userId: string, childId: string): string[] {
  try {
    const raw = window.localStorage.getItem(`family_theater_completed_${userId}_${childId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function writeCompletedShows(userId: string, childId: string, ids: string[]): void {
  try {
    window.localStorage.setItem(`family_theater_completed_${userId}_${childId}`, JSON.stringify(ids));
  } catch {
    // Ignore storage quota / private mode failures
  }
}

export function useForestTheater(child: ChildProfile) {
  const [scenarios, setScenarios] = useState<RoleplayScenario[]>([]);
  const [phase, setPhase] = useState<"lobby" | "stage" | "finale">("lobby");
  const [activeScene, setActiveScene] = useState<RoleplayScenario | null>(null);
  const [actNumber, setActNumber] = useState<number>(1);
  const [encoreMode, setEncoreMode] = useState<boolean>(false);
  const [promptOverride, setPromptOverride] = useState<string>("");
  const [curtainKey, setCurtainKey] = useState<number>(0);
  const [collectedProps, setCollectedProps] = useState<string[]>([]);
  const [userId, setUserId] = useState<string>(() => getCurrentUserId());
  const [completedShowIds, setCompletedShowIds] = useState<string[]>(() =>
    readCompletedShows(userId, child.id),
  );
  const [loadError, setLoadError] = useState("");
  const [reloadSeq, setReloadSeq] = useState(0);
  const [showParentHint, setShowParentHint] = useState(false);
  const [recording, setRecording] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [replaying, setReplaying] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [actionError, setActionError] = useState("");
  const [history, setHistory] = useState<TheaterExchangeEntry[]>([]);
  const [stars, setStars] = useState(0);
  const [burstKey, setBurstKey] = useState(0);
  const mountedRef = useRef(true);
  const sceneEpochRef = useRef(0);
  const recordAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    const unsub = subscribeSpeaking((s) => {
      if (mountedRef.current) setIsSpeaking(s);
    });
    return () => {
      mountedRef.current = false;
      sceneEpochRef.current += 1;
      recordAbortRef.current?.abort();
      unsub();
      stopSpeaking();
    };
  }, []);

  useEffect(() => {
    setCompletedShowIds(readCompletedShows(userId, child.id));
  }, [child.id, userId]);

  useEffect(() => {
    return subscribeCurrentUserId(() => setUserId(getCurrentUserId()));
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoadError("");
    apiClient
      .listRoleplayScenarios()
      .then((res) => {
        if (!cancelled) setScenarios(res.scenarios);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : "森林小剧场加载失败，请重试");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [reloadSeq]);

  const openShow = (scenario: RoleplayScenario) => {
    sceneEpochRef.current += 1;
    recordAbortRef.current?.abort();
    stopSpeaking();
    playCurtainOpen();
    setActiveScene(scenario);
    setActNumber(1);
    setEncoreMode(false);
    setPromptOverride("");
    setCollectedProps([]);
    setHistory([]);
    setActionError("");
    setRecording(false);
    setThinking(false);
    setReplaying(false);
    setShowParentHint(false);
    setCurtainKey((k) => k + 1);
    setPhase("stage");
    const firstPrompt = scenario.acts[0]?.prompt_en || scenario.opening_line_en;
    void speakText(firstPrompt, "en-US", {
      voice: scenario.host_voice,
      style: scenario.tts_style,
    });
  };

  const backToLobby = () => {
    sceneEpochRef.current += 1;
    recordAbortRef.current?.abort();
    stopSpeaking();
    playTapPop();
    setRecording(false);
    setThinking(false);
    setReplaying(false);
    setPromptOverride("");
    setPhase("lobby");
  };

  const startEncore = () => {
    if (!activeScene) return;
    sceneEpochRef.current += 1;
    stopSpeaking();
    playTapPop();
    setReplaying(false);
    setEncoreMode(true);
    const encorePrompt = "Encore! Want to play one more fun line together?";
    setPromptOverride(encorePrompt);
    setPhase("stage");
    void speakText(encorePrompt, "en-US", {
      voice: activeScene.host_voice,
      style: activeScene.tts_style,
    });
  };

  const sendUtterance = async (
    utterance: string,
    targetScene: RoleplayScenario | null = activeScene,
    pickedPropIcon?: string,
  ) => {
    const trimmed = utterance.trim().slice(0, 160);
    if (!targetScene || thinking || !trimmed) return;
    const myEpoch = sceneEpochRef.current;
    const currentAct = encoreMode ? 4 : actNumber;
    const recentHistory: Array<{ role: "host" | "child"; text: string }> = history
      .slice(-3)
      .flatMap((entry) => [
        { role: "child" as const, text: entry.childText },
        { role: "host" as const, text: entry.aiReply.reply_en },
      ]);
    setThinking(true);
    setActionError("");
    try {
      const res = await apiClient.submitRoleplayReply(child.id, targetScene.id, trimmed, {
        actNumber: currentAct,
        history: recentHistory,
      });
      if (!mountedRef.current || sceneEpochRef.current !== myEpoch) return;
      const reply = res.reply;
      const propIcon = reply.stage_prop_icon || pickedPropIcon || "";
      if (propIcon) setCollectedProps((prev) => [...prev.slice(-5), propIcon]);
      setStars((s) => s + 1);
      setBurstKey((k) => k + 1);
      setPromptOverride("");
      setHistory((prev) => [...prev, { actNumber: currentAct, childText: trimmed, aiReply: reply }]);
      setThinking(false);

      const stageStyle = targetScene.tts_style || "theater_lively";
      const spokenTurns: Array<{ text: string; lang: "en-US"; voice?: string; style?: string }> = [
        { text: reply.reply_en, lang: "en-US", voice: targetScene.host_voice, style: stageStyle },
      ];
      if (reply.co_star_line_en) {
        spokenTurns.push({
          text: reply.co_star_line_en,
          lang: "en-US",
          voice: targetScene.co_star_voice || "marin",
          style: stageStyle,
        });
      }

      if (!encoreMode && reply.show_completed) {
        playApplauseChime();
        setCompletedShowIds((prev) => {
          const next = prev.includes(targetScene.id) ? prev : [...prev, targetScene.id];
          writeCompletedShows(userId, child.id, next);
          return next;
        });
        setPhase("finale");
        if (targetScene.finale_line_en) {
          spokenTurns.push({
            text: targetScene.finale_line_en,
            lang: "en-US",
            voice: targetScene.host_voice,
            style: stageStyle,
          });
        }
        void speakSequence(spokenTurns);
        return;
      }

      playSuccessChime();
      if (!encoreMode && reply.next_act_number && reply.next_act_number <= targetScene.acts.length) {
        setActNumber(reply.next_act_number);
      }
      if (reply.next_prompt_en) {
        spokenTurns.push({
          text: reply.next_prompt_en,
          lang: "en-US",
          voice: targetScene.host_voice,
          style: stageStyle,
        });
      }
      void speakSequence(spokenTurns);
    } catch (err: unknown) {
      if (!mountedRef.current || sceneEpochRef.current !== myEpoch) return;
      setActionError(err instanceof Error ? err.message : "舞台信号晃了一下，再试一次吧！");
      setThinking(false);
    }
  };

  const handleVoiceSpeak = async () => {
    if (!activeScene || recording || thinking) return;
    const targetScene = activeScene;
    const myEpoch = sceneEpochRef.current;
    const controller = new AbortController();
    recordAbortRef.current = controller;
    setRecording(true);
    setActionError("");
    let heard: string | null = null;
    try {
      heard = await recordAndTranscribe(3400, { language: "en", signal: controller.signal });
    } finally {
      if (recordAbortRef.current === controller) recordAbortRef.current = null;
      if (mountedRef.current && sceneEpochRef.current === myEpoch) setRecording(false);
    }
    if (!mountedRef.current || controller.signal.aborted || sceneEpochRef.current !== myEpoch) {
      return;
    }
    if (!heard) {
      setActionError("刚刚声音有点轻，可以再点麦克风大声说一次，或者直接点下面的图画卡登台互动哦！");
      return;
    }
    await sendUtterance(heard, targetScene);
  };

  const replayLines: TheaterReplayLine[] = activeScene
    ? [
        {
          speakerZh: activeScene.host_name_zh,
          textEn: activeScene.acts[0]?.prompt_en || activeScene.opening_line_en,
          voice: activeScene.host_voice,
          style: activeScene.tts_style,
        },
        ...history.flatMap((h) => {
          const items: TheaterReplayLine[] = [
            {
              speakerZh: child.display_name,
              textEn: h.aiReply.recast_sentence_en,
              voice: "coral",
              style: "kid_cheerful",
            },
            {
              speakerZh: activeScene.host_name_zh,
              textEn: h.aiReply.reply_en,
              voice: activeScene.host_voice,
              style: activeScene.tts_style,
            },
          ];
          if (h.aiReply.co_star_line_en && activeScene.co_star_name_zh) {
            items.push({
              speakerZh: activeScene.co_star_name_zh,
              textEn: h.aiReply.co_star_line_en,
              voice: activeScene.co_star_voice || "marin",
              style: activeScene.tts_style,
            });
          }
          return items;
        }),
      ]
    : [];

  const handleReplayWholePlay = async () => {
    if (replaying || replayLines.length === 0) return;
    const myEpoch = sceneEpochRef.current;
    setReplaying(true);
    try {
      await speakSequence(
        replayLines.map((line) => ({
          text: line.textEn,
          lang: "en-US" as const,
          voice: line.voice,
          style: line.style,
        })),
      );
    } finally {
      if (mountedRef.current && sceneEpochRef.current === myEpoch) setReplaying(false);
    }
  };

  return {
    scenarios,
    phase,
    activeScene,
    actNumber,
    encoreMode,
    promptOverride,
    curtainKey,
    collectedProps,
    completedShowIds,
    loadError,
    showParentHint,
    recording,
    thinking,
    replaying,
    isSpeaking,
    actionError,
    history,
    stars,
    burstKey,
    replayLines,
    retryLoad: () => setReloadSeq((n) => n + 1),
    toggleParentHint: () => setShowParentHint((v) => !v),
    openShow,
    backToLobby,
    startEncore,
    sendUtterance,
    handleVoiceSpeak,
    handleReplayWholePlay,
  };
}

/**
 * Clears theater completion storage for one child (or all children of the
 * current user). Used on logout so a different account sees a clean slate.
 */
export function clearForestTheaterCompleted(childId?: string): void {
  if (childId !== undefined) {
    try {
      window.localStorage.removeItem(`family_theater_completed_${getCurrentUserId()}_${childId}`);
    } catch {
      // Ignore storage access failures.
    }
    return;
  }
  try {
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (key !== null && key.startsWith(`family_theater_completed_${getCurrentUserId()}_`)) {
        window.localStorage.removeItem(key);
      }
    }
  } catch {
    // Ignore storage access failures.
  }
}
