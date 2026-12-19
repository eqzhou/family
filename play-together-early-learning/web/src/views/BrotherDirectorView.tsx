import { ArrowLeft, CheckCircle2, ChevronDown, ChevronUp, Handshake, RefreshCw, Shuffle, Star, Volume2 } from "lucide-react";
import { type ReactElement, useEffect, useRef, useState } from "react";
import { apiClient } from "../services/apiClient";
import { useChildStars } from "../services/useChildStars";
import { speakText, stopSpeaking } from "../speech/speechBridge";
import { playSuccessChime, playTapPop } from "../speech/soundEffects";
import type { ChildProfile, ChildStarSummary, MissionSession } from "../types/api";
import { CelebrationBurst } from "../visualizers/CelebrationBurst";
import { ChangeGroupButton } from "../visualizers/ChangeGroupButton";
import { DirectorEnglishExtras } from "../visualizers/DirectorEnglishExtras";
import { InlineRetryCard } from "../visualizers/InlineRetryCard";
import { TokenIllustration } from "../visualizers/SvgIcons";

const MATH_SCENE_FILTERS = [
  { key: "all", label: "全部" },
  { key: "no_prop", label: "无道具" },
  { key: "meal", label: "餐桌" },
  { key: "toys", label: "积木玩具" },
  { key: "bedtime", label: "睡前" },
] as const;

const ENGLISH_SCENE_FILTERS = [
  { key: "all", label: "全部" },
  { key: "routine", label: "起床洗漱" },
  { key: "food", label: "餐桌美食" },
  { key: "tpr", label: "客厅律动" },
  { key: "hunt", label: "寻宝游戏" },
  { key: "bedtime", label: "睡前晚安" },
] as const;

interface Props {
  child: ChildProfile;
  track: "math" | "english";
  starSummary?: ChildStarSummary | null;
  onExit: () => void;
}

function renderBoldSegments(text: string): Array<string | ReactElement> {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, idx) =>
    part.startsWith("**") && part.endsWith("**") && part.length > 4 ? (
      <strong key={idx} className="font-extrabold text-[#D96B43]">
        {part.slice(2, -2)}
      </strong>
    ) : (
      part
    ),
  );
}

export function BrotherDirectorView({ child, track, starSummary, onExit }: Props): ReactElement {
  const starState = useChildStars(child.id, starSummary);
  const [scene, setScene] = useState<string>("all");
  const [session, setSession] = useState<MissionSession | null>(null);
  const [reloadReq, setReloadReq] = useState<{ seq: number; resume: boolean; scene: string }>({
    seq: 0,
    resume: true,
    scene: "all",
  });
  const [idx, setIdx] = useState(0);
  const [doneAll, setDoneAll] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [swapping, setSwapping] = useState(false);
  const [tipsOpen, setTipsOpen] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [starToast, setStarToast] = useState("");
  const [loadError, setLoadError] = useState("");
  const recentTitlesRef = useRef<string[]>([]);
  const nextTimerRef = useRef<number | null>(null);
  const activeSessionIdRef = useRef<string | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (nextTimerRef.current !== null) {
      window.clearTimeout(nextTimerRef.current);
      nextTimerRef.current = null;
    }
    activeSessionIdRef.current = null;
    stopSpeaking();
    setSession(null);
    setSubmitting(false);
    setLoadError("");
    setDoneAll(false);
    setFeedback("");
    setIdx(0);
    setTipsOpen(false);
    apiClient
      .startSession(child.id, track, reloadReq.resume, reloadReq.scene)
      .then((sess) => {
        if (!cancelled) {
          activeSessionIdRef.current = sess.session_id;
          setSession(sess);
          setIdx(Math.min(sess.current_step_idx ?? 0, Math.max(0, sess.steps.length - 1)));
          recentTitlesRef.current = sess.steps
            .map((s) => s.director_card?.title_zh ?? "")
            .filter(Boolean);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : "游戏卡加载失败，请重试");
      });
    return () => {
      cancelled = true;
      activeSessionIdRef.current = null;
      if (nextTimerRef.current !== null) window.clearTimeout(nextTimerRef.current);
      stopSpeaking();
    };
  }, [child.id, track, reloadReq]);

  const step = session?.steps[idx] ?? null;
  const card = step?.director_card ?? null;

  const handleSwapCard = async () => {
    if (!session || !step || swapping || submitting) return;
    playTapPop();
    setSwapping(true);
    try {
      const { director_card } = await apiClient.swapDirectorCard(session.session_id, step.step_id, {
        scene,
        excludeTitles: recentTitlesRef.current,
      });
      recentTitlesRef.current = [...recentTitlesRef.current.slice(-14), director_card.title_zh];
      setSession({
        ...session,
        steps: session.steps.map((s) => (s.step_id === step.step_id ? { ...s, director_card } : s)),
      });
      setTipsOpen(false);
      setFeedback("已换一张新卡，不计跳过也不扣整组奖励星！");
    } catch {
      setFeedback("换卡失败啦，稍后再试一次哦。");
    } finally {
      if (mountedRef.current) setSwapping(false);
    }
  };

  const handleRecordOutcome = async (status: "done" | "assisted" | "retry") => {
    if (!session || !step || submitting) return;
    const mySessionId = session.session_id;
    setSubmitting(true);
    try {
      const res = await apiClient.submitStep(mySessionId, step.step_id, status, 1);
      if (!mountedRef.current || activeSessionIdRef.current !== mySessionId) return;
      if (status !== "retry") playSuccessChime();
      const earned = res.stars_earned ?? 0;
      if (earned > 0) {
        starState.applyServerEarned(earned);
        setStarToast(`真棒！星星罐 +${earned} ⭐`);
        window.setTimeout(() => { if (mountedRef.current) setStarToast(""); }, 3500);
      }
      const nextOutcome = status === "done" ? "correct" : status === "assisted" ? "guided" : "skipped";
      setSession({
        ...session,
        steps: session.steps.map((s) =>
          s.step_id === step.step_id ? { ...s, completed: true, outcome: nextOutcome } : s,
        ),
      });
      setFeedback(res.coach_feedback_zh);
      if (res.session_completed) {
        setDoneAll(true);
        setSubmitting(false);
      } else {
        nextTimerRef.current = window.setTimeout(() => {
          nextTimerRef.current = null;
          if (!mountedRef.current || activeSessionIdRef.current !== mySessionId) return;
          setFeedback("");
          setTipsOpen(false);
          setIdx((prev) => Math.min(prev + 1, session.steps.length - 1));
          setSubmitting(false);
        }, 850);
      }
    } catch {
      if (!mountedRef.current || activeSessionIdRef.current !== mySessionId) return;
      setFeedback("网络开小差啦，请再点一次记录哦！");
      setSubmitting(false);
    }
  };

  if (doneAll && session) {
    const played = session.steps.filter((s) => s.completed && s.outcome !== "skipped").length;
    const total = session.steps.length;
    return (
      <div className="mx-auto flex min-h-screen max-w-lg flex-col items-center justify-center gap-5 px-6 text-center">
        <CelebrationBurst burstKey={starState.burstKey} />
        <TokenIllustration iconKey={played === total ? "trophy_crown" : "bear"} size={120} />
        {starState.sessionStars > 0 && (
          <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#D89216]/50 bg-[#FEF6E0] px-4 py-1.5 text-sm font-extrabold text-[#7D520A]">
            <Star className="h-4 w-4 fill-[#D89216] text-[#D89216]" /> 本组收获 +{starState.sessionStars} ⭐（星罐 {starState.availableStars}）
          </span>
        )}
        <h1 className="text-3xl font-extrabold text-[#2B241E]">
          {played ? `一起玩了 ${played} / ${total} 张卡` : "今天先休息吧"}
        </h1>
        <p className="text-base text-[#68594B]">
          {played === total ? "一起击个掌，整组完成奖励已到账！" : "跳过的卡片不计对错，等孩子有兴趣时再玩。"}
        </p>
        <div className="flex flex-wrap justify-center gap-3">
          <button type="button" onClick={() => { playTapPop(); setReloadReq((r) => ({ seq: r.seq + 1, resume: false, scene })); }} className="tactile-btn rounded-full border-[#2B241E] bg-[#F6D58E] px-7 py-3 text-base font-extrabold text-[#2B241E]">
            再换一组
          </button>
          <button type="button" onClick={onExit} className="tactile-btn rounded-full border-[#225C3E] bg-[#388660] px-7 py-3 text-base font-bold text-white">
            返回分科工坊
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto flex min-h-screen max-w-xl flex-col gap-4 px-5 py-6">
      <CelebrationBurst burstKey={starState.burstKey} />
      <header className="flex flex-wrap items-center justify-between gap-2">
        <button type="button" onClick={onExit} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 py-1.5 text-sm font-bold text-[#68594B] hover:bg-[#F3EAD8]">
          <ArrowLeft className="h-4 w-4" /> 返回
        </button>
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-full border-2 border-[#D89216]/45 bg-[#FEF6E0] px-3 py-1 text-xs font-extrabold text-[#7D520A]">
            <Star className="h-3.5 w-3.5 fill-[#D89216] text-[#D89216]" /> 星罐 {starState.availableStars}
          </span>
          {session && (
            <ChangeGroupButton disabled={submitting} onChange={() => setReloadReq((r) => ({ seq: r.seq + 1, resume: false, scene }))} />
          )}
        </div>
      </header>

      <div className="flex flex-wrap items-center gap-1.5">
        {(track === "english" ? ENGLISH_SCENE_FILTERS : MATH_SCENE_FILTERS).map((sf) => (
          <button
            key={sf.key}
            type="button"
            onClick={() => {
              playTapPop();
              setScene(sf.key);
              setReloadReq((r) => ({ seq: r.seq + 1, resume: false, scene: sf.key }));
            }}
            className={`rounded-full border px-3 py-1 text-xs font-extrabold ${
              scene === sf.key ? "border-[#2B241E] bg-[#F6D58E] text-[#2B241E]" : "border-[#2B241E]/25 bg-white text-[#68594B]"
            }`}
          >
            {sf.label}
          </button>
        ))}
      </div>

      {starToast && (
        <p role="status" className="animate-pop rounded-2xl border-2 border-[#D89216]/45 bg-[#FEF6E0] px-4 py-2 text-center text-sm font-extrabold text-[#7D520A]">
          ✨ {starToast}
        </p>
      )}

      {loadError ? (
        <InlineRetryCard message={loadError} onRetry={() => setReloadReq((r) => ({ seq: r.seq + 1, resume: true, scene }))} retryLabel="重新抽取游戏卡" />
      ) : !card ? (
        <div className="py-16 text-center font-bold text-[#68594B]">正在准备今日客厅游戏卡...</div>
      ) : (
        <div className="flex flex-col gap-4 rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] p-5 shadow-[0_8px_24px_rgba(43,36,30,0.08)] sm:p-6">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-bold text-[#68594B]">
              游戏卡 {idx + 1} / {session?.steps.length ?? 3} · 约 {card.duration_minutes} 分钟
            </span>
            <div className="flex items-center gap-2">
              {!step?.completed && (
                <button
                  type="button"
                  disabled={swapping || submitting}
                  onClick={() => void handleSwapCard()}
                  className="inline-flex items-center gap-1 rounded-full border border-[#2B241E]/30 bg-[#FAF6EE] px-3 py-1 text-xs font-extrabold text-[#2B241E] hover:bg-[#F3EAD8]"
                >
                  <Shuffle className="h-3.5 w-3.5" /> {swapping ? "换卡中..." : "换一张"}
                </button>
              )}
              <TokenIllustration iconKey={card.icon_key} size={46} />
            </div>
          </div>

          <h2 className="text-2xl font-extrabold text-[#2B241E]">{card.title_zh}</h2>

          <div className="rounded-2xl bg-[#FAF6EE] p-3.5">
            <p className="text-xs font-bold text-[#68594B]">需要随手道具：</p>
            <p className="mt-1 text-sm font-semibold text-[#2B241E]">{card.props_needed_zh}</p>
          </div>

          <button type="button" onClick={() => void speakText(card.spoken_english_cue, "en-US")} className="flex items-center gap-3 rounded-2xl border-2 border-[#2B241E] bg-[#F6D58E] px-4 py-3 text-left font-extrabold text-[#2B241E]">
            <Volume2 className="h-6 w-6 shrink-0" />
            <div>
              <div className="text-[11px] text-[#68594B]">{track === "math" ? "顺口说一句英文（可选）" : "听英文口令做动作"}</div>
              <div className="text-base">{card.spoken_english_cue}</div>
            </div>
          </button>

          {track === "english" && (
            <DirectorEnglishExtras
              childId={child.id}
              spokenCue={card.spoken_english_cue}
              relatedVocabIds={card.related_vocab_ids ?? []}
            />
          )}

          <div className="rounded-2xl border border-[#2B241E]/15 bg-[#FFFDF8] p-4">
            <p className="text-base leading-relaxed font-semibold text-[#2B241E]">
              {renderBoldSegments(card.parent_script_zh)}
            </p>
          </div>

          {(card.tip_2yo_zh || card.tip_4yo_zh) && (
            <div className="rounded-2xl border border-[#2B241E]/15 bg-[#FAF6EE]">
              <button
                type="button"
                aria-expanded={tipsOpen}
                onClick={() => setTipsOpen((v) => !v)}
                className="flex w-full items-center justify-between px-4 py-2.5 text-xs font-extrabold text-[#68594B]"
              >
                <span>分龄变式：2岁简化版 / 4岁进阶版</span>
                {tipsOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              </button>
              {tipsOpen && (
                <div className="flex flex-col gap-1.5 border-t border-[#2B241E]/10 px-4 py-3 text-xs font-semibold text-[#43372C]">
                  {card.tip_2yo_zh && <p>🌱 2岁简化：{card.tip_2yo_zh}</p>}
                  {card.tip_4yo_zh && <p>🚀 4岁进阶：{card.tip_4yo_zh}</p>}
                </div>
              )}
            </div>
          )}

          {feedback && <p className="rounded-xl bg-[#F4FBF7] px-4 py-2.5 text-center text-sm font-bold text-[#388660]">{feedback}</p>}

          <div className="grid grid-cols-3 gap-2 pt-1">
            <button type="button" disabled={submitting} onClick={() => void handleRecordOutcome("retry")} className="inline-flex items-center justify-center gap-1 rounded-2xl border-2 border-[#2B241E] bg-[#FAF6EE] py-3 text-xs font-bold text-[#2B241E] disabled:opacity-50 sm:text-sm">
              <RefreshCw className="h-4 w-4" /> 先跳过
            </button>
            <button type="button" disabled={submitting} onClick={() => void handleRecordOutcome("assisted")} className="inline-flex items-center justify-center gap-1 rounded-2xl border-2 border-[#2B241E] bg-[#FEF6E0] py-3 text-xs font-extrabold text-[#7D520A] disabled:opacity-50 sm:text-sm">
              <Handshake className="h-4 w-4" /> 一起完成
            </button>
            <button type="button" disabled={submitting} onClick={() => void handleRecordOutcome("done")} className="inline-flex items-center justify-center gap-1 rounded-2xl border-2 border-[#2B241E] bg-[#388660] py-3 text-xs font-extrabold text-white disabled:opacity-50 sm:text-sm">
              <CheckCircle2 className="h-4 w-4" /> 独立搞定
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
