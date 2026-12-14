import { useEffect, useRef, useState } from "react";
import { apiClient } from "./apiClient";
import {
  clearForestTheaterCompleted,
  readCompletedShows,
  writeCompletedShows,
} from "./theaterStorage.ts";
import {
  buildRecentTheaterHistory,
  buildTheaterReplayLines,
  buildTheaterReplaySegments,
  buildTheaterSpokenTurns,
  extractResumedTheaterTarget,
  persistTheaterProgress,
  resolveTheaterTurnOutcome,
  syncTheaterCompletedShows,
} from "./theaterResumeSync.ts";
import { useChildStars } from "./useChildStars";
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
import type { ChildProfile, ChildStarSummary, ResumeCursor, RoleplayScenario } from "../types/api";
import type { TheaterReplayLine } from "../visualizers/theater/TheaterCurtainCall";
import type { TheaterExchangeEntry } from "../visualizers/theater/TheaterReplyDock";

export { clearForestTheaterCompleted };

export function useForestTheater(
  child: ChildProfile,
  initialCursor?: ResumeCursor,
  starSummary?: ChildStarSummary | null,
) {
  const [scenarios, setScenarios] = useState<RoleplayScenario[]>([]);
  const [phase, setPhase] = useState<"lobby" | "stage" | "finale">("lobby");
  const [activeScene, setActiveScene] = useState<RoleplayScenario | null>(null);
  const [actNumber, setActNumber] = useState<number>(1);
  const [encoreMode, setEncoreMode] = useState<boolean>(false);
  const [stageClosing, setStageClosing] = useState<boolean>(false);
  const [promptOverride, setPromptOverride] = useState<string>("");
  const [curtainKey, setCurtainKey] = useState<number>(0);
  const [collectedProps, setCollectedProps] = useState<string[]>([]);
  const [userId, setUserId] = useState<string>(() => getCurrentUserId());
  const [completedShowIds, setCompletedShowIds] = useState<string[]>(() =>
    readCompletedShows(userId, child.id),
  );
  const [savedStageCursor, setSavedStageCursor] = useState<ResumeCursor | undefined>(initialCursor);
  const completedRef = useRef<string[]>(completedShowIds);
  completedRef.current = completedShowIds;
  const propsRef = useRef<string[]>(collectedProps);
  propsRef.current = collectedProps;
  const [loadError, setLoadError] = useState("");
  const [reloadSeq, setReloadSeq] = useState(0);
  const [showParentHint, setShowParentHint] = useState(false);
  const [recording, setRecording] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [replaying, setReplaying] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [actionError, setActionError] = useState("");
  const [history, setHistory] = useState<TheaterExchangeEntry[]>([]);
  const starState = useChildStars(child.id, starSummary);
  const mountedRef = useRef(true);
  const sceneEpochRef = useRef(0);
  const resumedOnceRef = useRef(false);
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
    const epoch = sceneEpochRef.current;
    const localShows = readCompletedShows(userId, child.id);
    setCompletedShowIds(localShows);
    syncTheaterCompletedShows(userId, child.id, localShows, (merged, savedCursor) => {
      if (!mountedRef.current || epoch !== sceneEpochRef.current || userId !== getCurrentUserId()) return false;
      setCompletedShowIds(merged);
      if (!initialCursor) setSavedStageCursor(savedCursor);
      return true;
    });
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
        if (cancelled) return;
        setScenarios(res.scenarios);
        if (!resumedOnceRef.current && initialCursor) {
          resumedOnceRef.current = true;
          const target = extractResumedTheaterTarget(res.scenarios, initialCursor);
          if (target) {
            sceneEpochRef.current += 1;
            setActiveScene(target.scenario);
            setActNumber(target.actNumber);
            setCollectedProps(target.collectedProps);
            setCurtainKey((k) => k + 1);
            setPhase("stage");
          }
        }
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

  const enterStage = (
    scenario: RoleplayScenario,
    startAct: number,
    initialProps: string[],
    persistFresh: boolean,
  ) => {
    sceneEpochRef.current += 1;
    recordAbortRef.current?.abort();
    stopSpeaking();
    playCurtainOpen();
    setActiveScene(scenario);
    setActNumber(startAct);
    setEncoreMode(false);
    setStageClosing(false);
    setPromptOverride("");
    setCollectedProps(initialProps);
    setHistory([]);
    setActionError("");
    setRecording(false);
    setThinking(false);
    setReplaying(false);
    setShowParentHint(false);
    setCurtainKey((k) => k + 1);
    setPhase("stage");
    if (persistFresh) {
      setSavedStageCursor(persistTheaterProgress(child.id, {
        scenario,
        actNumber: startAct,
        phase: "stage",
        collectedProps: initialProps,
        completedShowIds: completedRef.current,
      }));
    }
    const prompt = scenario.acts[startAct - 1]?.prompt_en || scenario.opening_line_en;
    void speakText(prompt, "en-US", { voice: scenario.host_voice, style: scenario.tts_style });
  };

  const openShow = (scenario: RoleplayScenario) => enterStage(scenario, 1, [], true);

  const resumeSavedShow = () => {
    const target = extractResumedTheaterTarget(scenarios, savedStageCursor);
    if (target) enterStage(target.scenario, target.actNumber, target.collectedProps, false);
  };

  const backToLobby = () => {
    sceneEpochRef.current += 1;
    recordAbortRef.current?.abort();
    stopSpeaking();
    playTapPop();
    setRecording(false);
    setThinking(false);
    setReplaying(false);
    setStageClosing(false);
    setPromptOverride("");
    setPhase("lobby");
  };

  const enterCurtainCall = () => {
    if (!activeScene) return;
    sceneEpochRef.current += 1;
    stopSpeaking();
    playTapPop();
    setStageClosing(false);
    setPhase("finale");
  };

  const startEncore = () => {
    if (!activeScene) return;
    sceneEpochRef.current += 1;
    stopSpeaking();
    playTapPop();
    setReplaying(false);
    setStageClosing(false);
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
    if (!targetScene || thinking || stageClosing || !trimmed) return;
    const myEpoch = sceneEpochRef.current;
    const currentAct = encoreMode ? 4 : actNumber;
    const recentHistory = buildRecentTheaterHistory(history);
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
      const nextProps = propIcon ? [...propsRef.current.slice(-5), propIcon] : propsRef.current;
      if (propIcon) setCollectedProps(nextProps);
      starState.applyServerEarned(res.stars_earned ?? 0);
      setPromptOverride("");
      setHistory((prev) => [...prev, { actNumber: currentAct, childText: trimmed, aiReply: reply }]);
      setThinking(false);

      const outcome = resolveTheaterTurnOutcome(targetScene, actNumber, encoreMode, reply);
      const spokenTurns = buildTheaterSpokenTurns(targetScene, reply, outcome.isFinale);

      if (outcome.isFinale) {
        playApplauseChime();
        const prevDone = completedRef.current;
        const nextCompleted = prevDone.includes(targetScene.id) ? prevDone : [...prevDone, targetScene.id];
        setCompletedShowIds(nextCompleted);
        writeCompletedShows(userId, child.id, nextCompleted);
        setSavedStageCursor(undefined);
        persistTheaterProgress(child.id, {
          scenario: targetScene,
          actNumber: outcome.persistActNumber,
          phase: outcome.persistPhase,
          collectedProps: nextProps,
          completedShowIds: nextCompleted,
        });
        setStageClosing(true);
        setPromptOverride(outcome.promptOverride);
        void speakSequence(spokenTurns);
        return;
      }

      playSuccessChime();
      if (outcome.nextActNumber !== actNumber) setActNumber(outcome.nextActNumber);
      if (!encoreMode) {
        setSavedStageCursor(persistTheaterProgress(child.id, {
          scenario: targetScene,
          actNumber: outcome.persistActNumber,
          phase: outcome.persistPhase,
          collectedProps: nextProps,
          completedShowIds: completedRef.current,
        }));
      }
      void speakSequence(spokenTurns);
    } catch (err: unknown) {
      if (!mountedRef.current || sceneEpochRef.current !== myEpoch) return;
      setActionError(err instanceof Error ? err.message : "舞台信号晃了一下，再试一次吧！");
      setThinking(false);
    }
  };

  const handleVoiceSpeak = async () => {
    if (!activeScene || recording || thinking || stageClosing) return;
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

  const replayLines: TheaterReplayLine[] = buildTheaterReplayLines(
    activeScene,
    history,
    child.display_name,
  );

  const handleReplayWholePlay = async () => {
    if (replaying || replayLines.length === 0) return;
    const myEpoch = sceneEpochRef.current;
    setReplaying(true);
    try {
      await speakSequence(buildTheaterReplaySegments(replayLines));
    } finally {
      if (mountedRef.current && sceneEpochRef.current === myEpoch) setReplaying(false);
    }
  };

  return {
    scenarios, phase, activeScene, actNumber, encoreMode, stageClosing, promptOverride, curtainKey,
    collectedProps, completedShowIds, loadError, showParentHint, recording, thinking,
    replaying, isSpeaking, actionError, history, replayLines,
    stars: starState.sessionStars,
    totalStars: starState.availableStars,
    burstKey: starState.burstKey,
    resumableShow: extractResumedTheaterTarget(scenarios, savedStageCursor),
    resumeSavedShow,
    retryLoad: () => setReloadSeq((n) => n + 1),
    toggleParentHint: () => setShowParentHint((v) => !v),
    openShow, backToLobby, enterCurtainCall, startEncore, sendUtterance, handleVoiceSpeak, handleReplayWholePlay,
  };
}
