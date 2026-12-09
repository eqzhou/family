import { ArrowLeft, Eye, Loader2, Mic, Sparkles, Star, Volume2 } from "lucide-react";
import { type ReactElement, useEffect, useRef, useState } from "react";
import { apiClient } from "../services/apiClient";
import {
  canUseMicrophone,
  recordAndTranscribe,
  speakSequence,
  speakText,
  stopSpeaking,
} from "../speech/speechBridge";
import { playSuccessChime, playTapPop } from "../speech/soundEffects";
import type { ChildProfile, RoleplayScenario, RoleplayTurnResponse } from "../types/api";
import { CelebrationBurst } from "../visualizers/CelebrationBurst";
import { InlineRetryCard } from "../visualizers/InlineRetryCard";
import { TokenIllustration } from "../visualizers/SvgIcons";

interface Props {
  child: ChildProfile;
  onBack: () => void;
}

interface ExchangeEntry {
  childText: string;
  aiReply: RoleplayTurnResponse;
}

export function ForestTheaterView({ child, onBack }: Props): ReactElement {
  const [scenarios, setScenarios] = useState<RoleplayScenario[]>([]);
  const [activeIdx, setActiveIdx] = useState(0);
  const [loadError, setLoadError] = useState("");
  const [reloadSeq, setReloadSeq] = useState(0);
  const [showParentHint, setShowParentHint] = useState(false);
  const [recording, setRecording] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [actionError, setActionError] = useState("");
  const [history, setHistory] = useState<ExchangeEntry[]>([]);
  const [stars, setStars] = useState(0);
  const [burstKey, setBurstKey] = useState(0);
  const mountedRef = useRef(true);
  const sceneEpochRef = useRef(0);
  const recordAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      sceneEpochRef.current += 1;
      recordAbortRef.current?.abort();
      stopSpeaking();
    };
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

  const activeScene = scenarios[activeIdx] ?? null;
  const latestExchange = history[history.length - 1] ?? null;
  const activePromptEn = latestExchange
    ? latestExchange.aiReply.next_prompt_en
    : (activeScene?.opening_line_en ?? "");

  useEffect(() => {
    if (!activeScene) return;
    sceneEpochRef.current += 1;
    recordAbortRef.current?.abort();
    setRecording(false);
    setThinking(false);
    setHistory([]);
    setActionError("");
    void speakText(activeScene.opening_line_en, "en-US");
  }, [activeScene?.id]);

  const sendUtterance = async (utterance: string, targetScene: RoleplayScenario | null = activeScene) => {
    const trimmed = utterance.trim().slice(0, 160);
    if (!targetScene || thinking || !trimmed) return;
    const myEpoch = sceneEpochRef.current;
    setThinking(true);
    setActionError("");
    try {
      const res = await apiClient.submitRoleplayReply(child.id, targetScene.id, trimmed);
      if (!mountedRef.current || sceneEpochRef.current !== myEpoch) return;
      playSuccessChime();
      setStars((s) => s + 1);
      setBurstKey((k) => k + 1);
      setHistory((prev) => [...prev.slice(-2), { childText: trimmed, aiReply: res.reply }]);
      setThinking(false);
      void speakSequence(
        res.reply.next_prompt_en
          ? [
              { text: res.reply.reply_en, lang: "en-US" },
              { text: res.reply.next_prompt_en, lang: "en-US" },
            ]
          : [{ text: res.reply.reply_en, lang: "en-US" }],
      );
    } catch (err: unknown) {
      if (!mountedRef.current || sceneEpochRef.current !== myEpoch) return;
      setActionError(err instanceof Error ? err.message : "小伙伴信号晃了一下，再试一次吧！");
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
      heard = await recordAndTranscribe(3200, { language: "en", signal: controller.signal });
    } finally {
      if (recordAbortRef.current === controller) {
        recordAbortRef.current = null;
      }
      if (mountedRef.current && sceneEpochRef.current === myEpoch) {
        setRecording(false);
      }
    }
    if (!mountedRef.current || controller.signal.aborted || sceneEpochRef.current !== myEpoch) {
      return;
    }
    if (!heard) {
      setActionError("刚刚声音有点轻，可以再点麦克风大声说一次，或者直接点下面的图画卡片回应哦！");
      return;
    }
    await sendUtterance(heard, targetScene);
  };

  return (
    <div className="mx-auto flex min-h-screen max-w-4xl flex-col gap-5 px-4 pb-10 pt-3 sm:px-8 sm:pt-5">
      <CelebrationBurst burstKey={burstKey} />
      <header className="sticky top-2 z-20 flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[#2B241E]/12 bg-[#FAF5EB]/90 px-3.5 py-2.5 shadow-[0_6px_20px_-8px_rgba(74,52,30,0.14)] backdrop-blur-md">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              playTapPop();
              stopSpeaking();
              onBack();
            }}
            className="tactile-btn inline-flex items-center gap-1.5 rounded-xl border-[#2B241E]/22 bg-[#FFFDF8] px-3.5 py-1.5 text-sm font-extrabold text-[#2B241E] hover:bg-[#F3EAD8]"
          >
            <ArrowLeft className="h-4 w-4" /> 工坊
          </button>
          <span className="hidden text-base font-extrabold text-[#2B241E] sm:inline">
            {child.display_name} · AI 森林情景小剧场
          </span>
        </div>

        <div
          key={`star-${burstKey}`}
          className={`inline-flex items-center gap-1.5 rounded-full border-2 border-[#D89216]/45 bg-[#FEF6E0] px-4 py-1.5 text-sm font-extrabold text-[#7D520A] ${
            burstKey > 0 ? "animate-star-bump" : ""
          }`}
        >
          <Star className="h-4 w-4 fill-[#D89216] text-[#D89216]" />
          对话自信星 × {stars}
        </div>
      </header>

      {loadError ? (
        <InlineRetryCard
          message={loadError}
          onRetry={() => setReloadSeq((n) => n + 1)}
          retryLabel="重新打开森林剧场"
        />
      ) : !activeScene ? (
        <p className="py-12 text-center font-bold text-[#68594B]">正在布置森林小剧场舞台...</p>
      ) : (
        <>
          {/* Scenario selector pills */}
          <nav className="flex flex-wrap items-center justify-center gap-2">
            {scenarios.map((sc, idx) => (
              <button
                key={sc.id}
                type="button"
                onClick={() => {
                  playTapPop();
                  setActiveIdx(idx);
                }}
                className={`inline-flex items-center gap-2 rounded-full border-2 border-[#2B241E] px-4 py-1.5 text-xs font-extrabold transition sm:text-sm ${
                  activeIdx === idx ? "scale-105 bg-[#F6D58E]" : "bg-[#FFFDF8] hover:bg-[#FFF9EB]"
                }`}
              >
                <TokenIllustration iconKey={sc.host_icon} size={24} />
                <span>{sc.title_zh}</span>
              </button>
            ))}
          </nav>

          {/* Animal host interactive stage */}
          <section
            style={{ backgroundColor: activeScene.setting_bg }}
            className="paper-card flex flex-col gap-5 rounded-3xl p-5 sm:p-7"
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <TokenIllustration iconKey={activeScene.host_icon} size={86} />
                <div>
                  <span className="rounded-full bg-white/90 px-3 py-0.5 text-xs font-extrabold text-[#68594B]">
                    {activeScene.host_name_zh} · {activeScene.title_en}
                  </span>
                  <p className="mt-1.5 text-xl font-extrabold leading-snug text-[#2B241E] sm:text-2xl">
                    “{activePromptEn}”
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label="再听小伙伴说话"
                  onClick={() => void speakText(activePromptEn, "en-US")}
                  className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-[#2B241E] bg-[#F6D58E] shadow-xs transition hover:scale-105"
                >
                  <Volume2 className="h-6 w-6" />
                </button>
                <button
                  type="button"
                  onClick={() => setShowParentHint((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-full border border-[#2B241E]/25 bg-white/85 px-3 py-1.5 text-xs font-bold text-[#68594B]"
                >
                  <Eye className="h-3.5 w-3.5" /> {showParentHint ? "隐藏提示" : "爸妈提示"}
                </button>
              </div>
            </div>

            {showParentHint && (
              <p className="rounded-2xl bg-white/85 px-4 py-2.5 text-xs font-bold text-[#68594B]">
                💡 {activeScene.parent_hint_zh}
              </p>
            )}

            {/* Latest Recasting warm celebration bubble */}
            {latestExchange && (
              <div className="animate-pop flex flex-col gap-2 rounded-2xl border-2 border-[#388660]/45 bg-[#EBF7F0] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#225C3E]">
                    <Sparkles className="h-4 w-4" /> 你刚才说 / 选了：“{latestExchange.childText}”
                  </span>
                  <button
                    type="button"
                    onClick={() => void speakText(latestExchange.aiReply.recast_sentence_en, "en-US")}
                    className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-xs font-extrabold text-[#388660]"
                  >
                    <Volume2 className="h-3.5 w-3.5" /> 跟读完整好句
                  </button>
                </div>
                <p className="text-lg font-extrabold text-[#2B241E]">
                  {latestExchange.aiReply.reply_en}
                </p>
                <p className="text-xs font-bold text-[#388660]">
                  ✨ 温柔扩句示范：{latestExchange.aiReply.recast_sentence_en} ·{" "}
                  {latestExchange.aiReply.praise_zh}
                </p>
              </div>
            )}

            {actionError && (
              <p className="rounded-2xl bg-[#FFF5EE] px-4 py-2.5 text-center text-sm font-bold text-[#D96B43]">
                {actionError}
              </p>
            )}

            {/* Zero-pressure dual reply: big Microphone OR picture quick-reply cards */}
            <div className="flex flex-col items-center gap-4 border-t border-[#2B241E]/10 pt-4">
              {canUseMicrophone() && (
                <button
                  type="button"
                  disabled={recording || thinking}
                  onClick={() => void handleVoiceSpeak()}
                  className={`inline-flex items-center gap-2.5 rounded-full border-2 border-[#2B241E] px-7 py-3.5 text-base font-extrabold text-white shadow-sm transition hover:scale-105 active:scale-95 disabled:opacity-55 ${
                    recording ? "animate-pulse bg-[#D96B43]" : "bg-[#388660]"
                  }`}
                >
                  {thinking ? (
                    <>
                      <Loader2 className="h-5 w-5 animate-spin" /> 小伙伴正在开心回应...
                    </>
                  ) : (
                    <>
                      <Mic className="h-5 w-5" />
                      {recording ? "正在认真听你讲英文..." : "按一下，用英文大声回答小伙伴！"}
                    </>
                  )}
                </button>
              )}

              <p className="text-xs font-bold text-[#68594B]">
                害羞不想张嘴也没关系！直接点下面的彩色图画卡，一样可以和小伙伴快乐对话：
              </p>

              <div className="grid w-full grid-cols-2 gap-3 sm:grid-cols-4">
                {activeScene.quick_replies.map((qr) => (
                  <button
                    key={qr.id}
                    type="button"
                    disabled={thinking || recording}
                    onClick={() => {
                      playTapPop();
                      void sendUtterance(qr.label_en);
                    }}
                    className="flex flex-col items-center gap-2 rounded-3xl border-2 border-[#2B241E] bg-white p-3.5 text-center shadow-xs transition hover:-translate-y-1 hover:bg-[#FFF9EB] active:scale-95 disabled:opacity-50"
                  >
                    <TokenIllustration iconKey={qr.icon_key} size={62} tintHex={qr.color_hex} />
                    <span className="text-xs font-extrabold text-[#2B241E] sm:text-sm">
                      {qr.label_en}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
