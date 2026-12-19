import { useEffect, useRef, useState } from "react";
import { apiClient } from "./apiClient";
import { clearForestTheaterCompleted, readCompletedShows, writeCompletedShows } from "./theaterStorage.ts";
import {
  buildRecentTheaterHistory, buildTheaterReplayLines, buildTheaterSpokenTurns,
  extractResumedTheaterTarget, persistTheaterProgress, resolveTheaterTurnOutcome,
  syncTheaterCompletedShows,
} from "./theaterResumeSync.ts";
import { useChildStars } from "./useChildStars";
import { useTheaterRecorder } from "./useTheaterRecorder";
import { getCurrentUserId, subscribeCurrentUserId } from "./userScope.ts";
import { type PlaybackHandle, playRecordedBlobWithHandle } from "../speech/manualRecorder";
import { speakSequence, speakText, stopSpeaking, subscribeSpeaking } from "../speech/speechBridge";
import { playApplauseChime, playCurtainOpen, playSuccessChime, playTapPop } from "../speech/soundEffects";
import type { ChildProfile, ChildStarSummary, ResumeCursor, RoleplayQuickReply, RoleplayScenario } from "../types/api";
import type { CustomTheaterReq, TheaterCollectionDTO } from "../types/theater";
import type { TheaterReplayLine } from "../visualizers/theater/TheaterCurtainCall";
import type { TheaterExchangeEntry } from "../visualizers/theater/TheaterReplyDock";
export { clearForestTheaterCompleted };
const EMPTY_COLLECTION: TheaterCollectionDTO = {
  completed_show_ids: [], unlocked_badges: [], collected_props: [], total_plays: 0, role_swap_count: 0, recent_playbills: [],
};

export function useForestTheater(
  child: ChildProfile,
  initialCursor?: ResumeCursor,
  starSummary?: ChildStarSummary | null,
) {
  const [scenarios, setScenarios] = useState<RoleplayScenario[]>([]);
  const [collection, setCollection] = useState<TheaterCollectionDTO>(EMPTY_COLLECTION);
  const [phase, setPhase] = useState<"lobby" | "stage" | "finale">("lobby");
  const [activeScene, setActiveScene] = useState<RoleplayScenario | null>(null);
  const [isCustomScene, setIsCustomScene] = useState(false);
  const [roleSwapMode, setRoleSwapMode] = useState(false);
  const [dynamicReplies, setDynamicReplies] = useState<RoleplayQuickReply[]>([]);
  const [actNumber, setActNumber] = useState<number>(1);
  const [encoreMode, setEncoreMode] = useState<boolean>(false);
  const [stageClosing, setStageClosing] = useState<boolean>(false);
  const [promptOverride, setPromptOverride] = useState<string>("");
  const [curtainKey, setCurtainKey] = useState<number>(0);
  const [collectedProps, setCollectedProps] = useState<string[]>([]);
  const [userId, setUserId] = useState<string>(() => getCurrentUserId());
  const [completedShowIds, setCompletedShowIds] = useState<string[]>(() => readCompletedShows(userId, child.id));
  const [savedStageCursor, setSavedStageCursor] = useState<ResumeCursor | undefined>(initialCursor);
  const [loadError, setLoadError] = useState("");
  const [reloadSeq, setReloadSeq] = useState(0);
  const [showParentHint, setShowParentHint] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [replaying, setReplaying] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [actionError, setActionError] = useState("");
  const [history, setHistory] = useState<TheaterExchangeEntry[]>([]);
  const [creatingCustom, setCreatingCustom] = useState(false);

  const completedRef = useRef<string[]>(completedShowIds);
  completedRef.current = completedShowIds;
  const propsRef = useRef<string[]>(collectedProps);
  propsRef.current = collectedProps;
  const mountedRef = useRef(true);
  const sceneEpochRef = useRef(0);
  const activeChildIdRef = useRef(child.id);
  activeChildIdRef.current = child.id;
  const replayHandleRef = useRef<PlaybackHandle | null>(null);
  const resumedOnceRef = useRef(false);
  const recorder = useTheaterRecorder();
  const starState = useChildStars(child.id, starSummary);

  useEffect(() => {
    mountedRef.current = true;
    const unsub = subscribeSpeaking((s) => { if (mountedRef.current) setIsSpeaking(s); });
    return () => {
      mountedRef.current = false;
      sceneEpochRef.current += 1;
      unsub();
      stopSpeaking();
    };
  }, []);

  useEffect(() => subscribeCurrentUserId(() => setUserId(getCurrentUserId())), []);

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
    const reqChildId = child.id;
    void apiClient.getTheaterCollection(reqChildId).then((col) => {
      if (!mountedRef.current || activeChildIdRef.current !== reqChildId || userId !== getCurrentUserId()) return;
      setCollection(col);
      const merged = Array.from(new Set([...completedRef.current, ...col.completed_show_ids]));
      setCompletedShowIds(merged);
      writeCompletedShows(userId, reqChildId, merged);
    }).catch(() => undefined);
  }, [child.id, userId]);

  useEffect(() => {
    let cancelled = false;
    setLoadError("");
    apiClient.listRoleplayScenarios().then((res) => {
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
    }).catch((err: unknown) => {
      if (!cancelled) setLoadError(err instanceof Error ? err.message : "森林小剧场加载失败，请重试");
    });
    return () => { cancelled = true; };
  }, [reloadSeq]);

  const enterStage = (
    scenario: RoleplayScenario,
    startAct: number,
    initialProps: string[],
    persistFresh: boolean,
    opts?: { isCustom?: boolean; swap?: boolean },
  ) => {
    sceneEpochRef.current += 1;
    recorder.clearRecordedClips();
    stopSpeaking();
    playCurtainOpen();
    const swap = opts?.swap ?? roleSwapMode;
    setIsCustomScene(Boolean(opts?.isCustom));
    setActiveScene(scenario);
    setActNumber(startAct);
    setEncoreMode(false);
    setStageClosing(false);
    setPromptOverride("");
    setDynamicReplies([]);
    setCollectedProps(initialProps);
    setHistory([]);
    setActionError("");
    setThinking(false);
    setReplaying(false);
    setShowParentHint(false);
    setCurtainKey((k) => k + 1);
    setPhase("stage");

    if (persistFresh && !opts?.isCustom) {
      setSavedStageCursor(persistTheaterProgress(child.id, {
        scenario, actNumber: startAct, phase: "stage",
        collectedProps: initialProps, completedShowIds: completedRef.current,
      }));
    }
    if (swap && startAct === 1 && !opts?.isCustom) {
      const myEpoch = sceneEpochRef.current;
      void apiClient.getRoleSwapOpening(scenario.id).then((res) => {
        if (!mountedRef.current || sceneEpochRef.current !== myEpoch) return;
        setPromptOverride(res.prompt_en);
        setDynamicReplies(res.quick_replies);
        void speakText(res.prompt_en, "en-US", { voice: scenario.host_voice, style: scenario.tts_style });
      }).catch(() => undefined);
      return;
    }
    const prompt = scenario.acts[startAct - 1]?.prompt_en || scenario.opening_line_en;
    void speakText(prompt, "en-US", { voice: scenario.host_voice, style: scenario.tts_style });
  };

  const openShow = (scenario: RoleplayScenario) => enterStage(scenario, 1, [], true);

  const createAndOpenCustomShow = async (req: CustomTheaterReq): Promise<boolean> => {
    setCreatingCustom(true);
    setActionError("");
    try {
      const { scenario } = await apiClient.createCustomTheater(req);
      if (!mountedRef.current) return false;
      enterStage(scenario, 1, [], false, { isCustom: true, swap: false });
      return true;
    } catch (err: unknown) {
      if (mountedRef.current) setActionError(err instanceof Error ? err.message : "定制剧场创建失败");
      return false;
    } finally {
      if (mountedRef.current) setCreatingCustom(false);
    }
  };

  const resumeSavedShow = () => {
    const target = extractResumedTheaterTarget(scenarios, savedStageCursor);
    if (target) enterStage(target.scenario, target.actNumber, target.collectedProps, false, { swap: false });
  };

  const backToLobby = () => {
    sceneEpochRef.current += 1;
    replayHandleRef.current?.stop();
    replayHandleRef.current = null;
    recorder.cancelActiveRecording();
    stopSpeaking();
    playTapPop();
    setThinking(false);
    setReplaying(false);
    setStageClosing(false);
    setPromptOverride("");
    setDynamicReplies([]);
    setPhase("lobby");
  };

  const sendUtterance = async (
    utterance: string,
    targetScene: RoleplayScenario | null = activeScene,
    pickedPropIcon?: string,
    childAudioUrl?: string,
  ) => {
    const trimmed = utterance.trim().slice(0, 160);
    if (!targetScene || thinking || stageClosing || !trimmed) return;
    const myEpoch = sceneEpochRef.current;
    const currentAct = encoreMode ? 4 : actNumber;
    const priorChoices = history.map((h) => h.childText);
    setThinking(true);
    setActionError("");
    recorder.clearRecastMessage();
    try {
      const res = await apiClient.submitRoleplayReply(child.id, targetScene.id, trimmed, {
        actNumber: currentAct,
        history: buildRecentTheaterHistory(history),
        priorChoices,
        roleSwap: roleSwapMode && !isCustomScene,
        collectedProps: propsRef.current,
        customScenario: isCustomScene ? targetScene : null,
      });
      if (!mountedRef.current || sceneEpochRef.current !== myEpoch) return;
      const reply = res.reply;
      const propIcon = reply.stage_prop_icon || pickedPropIcon || "";
      const nextProps = propIcon ? [...propsRef.current.slice(-5), propIcon] : propsRef.current;
      if (propIcon) setCollectedProps(nextProps);
      if (res.collection) setCollection(res.collection);
      starState.applyServerEarned(res.stars_earned ?? 0);
      setPromptOverride("");
      setDynamicReplies(reply.next_quick_replies ?? []);
      setHistory((prev) => [...prev, { actNumber: currentAct, childText: trimmed, aiReply: reply, childAudioUrl }]);
      setThinking(false);

      const outcome = resolveTheaterTurnOutcome(targetScene, actNumber, encoreMode, reply);
      const spokenTurns = buildTheaterSpokenTurns(targetScene, reply, outcome.isFinale);
      if (outcome.isFinale) {
        playApplauseChime();
        const nextCompleted = completedRef.current.includes(targetScene.id)
          ? completedRef.current
          : [...completedRef.current, targetScene.id];
        setCompletedShowIds(nextCompleted);
        writeCompletedShows(userId, child.id, nextCompleted);
        setSavedStageCursor(undefined);
        if (!isCustomScene) {
          persistTheaterProgress(child.id, {
            scenario: targetScene, actNumber: outcome.persistActNumber, phase: outcome.persistPhase,
            collectedProps: nextProps, completedShowIds: nextCompleted,
          });
        }
        setStageClosing(true);
        setPromptOverride(outcome.promptOverride);
        void speakSequence(spokenTurns);
        return;
      }
      playSuccessChime();
      if (outcome.nextActNumber !== actNumber) setActNumber(outcome.nextActNumber);
      if (!encoreMode && !isCustomScene) {
        setSavedStageCursor(persistTheaterProgress(child.id, {
          scenario: targetScene, actNumber: outcome.persistActNumber, phase: outcome.persistPhase,
          collectedProps: nextProps, completedShowIds: completedRef.current,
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
    if (!activeScene || thinking || stageClosing) return;
    const targetScene = activeScene;
    setActionError("");
    await recorder.toggleVoiceCapture(async (heard, audioUrl) => {
      if (!mountedRef.current) return;
      if (!heard) {
        setActionError("刚刚声音有点轻，可以再点麦克风说一次，或者点卡片试听后登台哦！");
        return;
      }
      await sendUtterance(heard, targetScene, undefined, audioUrl);
    });
  };

  const replayLines: TheaterReplayLine[] = buildTheaterReplayLines(activeScene, history, child.display_name);

  const handleReplayWholePlay = async () => {
    if (replaying || replayLines.length === 0) return;
    const myEpoch = sceneEpochRef.current;
    setReplaying(true);
    try {
      // Play child's real recorded audio blobs inline alongside AI voices!
      for (const line of replayLines) {
        if (!mountedRef.current || sceneEpochRef.current !== myEpoch) break;
        if (line.audioBlobUrl) {
          const handle = playRecordedBlobWithHandle(line.audioBlobUrl);
          replayHandleRef.current = handle;
          const playedReal = await handle.promise;
          if (replayHandleRef.current === handle) replayHandleRef.current = null;
          if (playedReal) continue;
          if (!mountedRef.current || sceneEpochRef.current !== myEpoch) break;
        }
        await speakText(line.textEn, "en-US", { voice: line.voice, style: line.style });
      }
    } finally {
      if (mountedRef.current && sceneEpochRef.current === myEpoch) setReplaying(false);
    }
  };

  const startEncore = () => {
    if (!activeScene) return;
    sceneEpochRef.current += 1; stopSpeaking(); playTapPop(); setReplaying(false);
    setStageClosing(false); setEncoreMode(true); setDynamicReplies([]);
    const p = "Encore! Want to play one more fun line together?";
    setPromptOverride(p); setPhase("stage");
    void speakText(p, "en-US", { voice: activeScene.host_voice, style: activeScene.tts_style });
  };
  const enterCurtainCall = () => {
    if (!activeScene) return;
    sceneEpochRef.current += 1; stopSpeaking(); playTapPop(); setStageClosing(false); setPhase("finale");
  };
  return {
    scenarios, collection, phase, activeScene, roleSwapMode, dynamicReplies, actNumber, encoreMode,
    stageClosing, promptOverride, curtainKey, collectedProps, completedShowIds, loadError,
    showParentHint, recording: recorder.recording, recastRecording: recorder.recastRecording,
    recastMessage: recorder.recastMessage, thinking, replaying, isSpeaking, actionError,
    history, replayLines, creatingCustom,
    stars: starState.sessionStars, totalStars: starState.availableStars, burstKey: starState.burstKey,
    resumableShow: extractResumedTheaterTarget(scenarios, savedStageCursor),
    setRoleSwapMode, createAndOpenCustomShow, resumeSavedShow,
    retryLoad: () => setReloadSeq((n) => n + 1), toggleParentHint: () => setShowParentHint((v) => !v),
    openShow, backToLobby, sendUtterance, handleVoiceSpeak, handleReplayWholePlay,
    runRecastRepeat: (sentence: string) => void recorder.runRecastRepeatChallenge(sentence, () => starState.recordClientStar("vocab_wall", "森林剧场·金话筒跟读挑战")),
    enterCurtainCall, startEncore,
  };
}
