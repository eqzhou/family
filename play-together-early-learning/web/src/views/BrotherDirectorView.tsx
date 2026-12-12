import { ArrowLeft, CheckCircle2, RefreshCw, Volume2 } from "lucide-react";
import { type ReactElement, useEffect, useRef, useState } from "react";
import { apiClient } from "../services/apiClient";
import { speakText, stopSpeaking } from "../speech/speechBridge";
import { playSuccessChime, playTapPop } from "../speech/soundEffects";
import type { ChildProfile, MissionSession } from "../types/api";
import { InlineRetryCard } from "../visualizers/InlineRetryCard";
import { TokenIllustration } from "../visualizers/SvgIcons";

interface Props {
  child: ChildProfile;
  track: "math" | "english";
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

export function BrotherDirectorView({ child, track, onExit }: Props): ReactElement {
  const [session, setSession] = useState<MissionSession | null>(null);
  const [reloadReq, setReloadReq] = useState<{ seq: number; resume: boolean }>({
    seq: 0,
    resume: true,
  });
  const [idx, setIdx] = useState(0);
  const [doneAll, setDoneAll] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [loadError, setLoadError] = useState("");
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
    apiClient
      .startSession(child.id, track, reloadReq.resume)
      .then((sess) => {
        if (!cancelled) {
          activeSessionIdRef.current = sess.session_id;
          setSession(sess);
          setIdx(Math.min(sess.current_step_idx ?? 0, Math.max(0, sess.steps.length - 1)));
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : "游戏卡加载失败，请重试");
        }
      });
    return () => {
      cancelled = true;
      activeSessionIdRef.current = null;
      if (nextTimerRef.current !== null) {
        window.clearTimeout(nextTimerRef.current);
        nextTimerRef.current = null;
      }
      stopSpeaking();
    };
  }, [child.id, track, reloadReq]);

  const step = session?.steps[idx] ?? null;
  const card = step?.director_card ?? null;

  const handleRecordOutcome = async (status: "done" | "retry") => {
    if (!session || !step || submitting) return;
    const mySessionId = session.session_id;
    setSubmitting(true);
    try {
      const res = await apiClient.submitStep(mySessionId, step.step_id, status, 1);
      if (!mountedRef.current || activeSessionIdRef.current !== mySessionId) return;
      if (res.correct) playSuccessChime();
      setSession({
        ...session,
        steps: session.steps.map((s) => s.step_id === step.step_id
          ? { ...s, completed: true, outcome: res.correct ? "correct" : "skipped" }
          : s),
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
        <div className="animate-float-slow">
          <TokenIllustration iconKey={played === total ? "trophy_crown" : "bear"} size={120} />
        </div>
        <h1 className="text-3xl font-extrabold text-[#2B241E]">{played ? `一起玩了 ${played} / ${total} 张卡` : "今天先休息吧"}</h1>
        <p className="text-base leading-relaxed text-[#68594B]">
          {played === total ? "一起击个掌，今天就玩到这里吧！" : "跳过的卡片不计对错，等孩子有兴趣时再玩。"}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => {
              playTapPop();
              setReloadReq((r) => ({ seq: r.seq + 1, resume: false }));
            }}
            className="tactile-btn rounded-full border-[#2B241E] bg-[#F6D58E] px-7 py-3 text-base font-extrabold text-[#2B241E]"
          >
            再换一组
          </button>
          <button
            type="button"
            onClick={onExit}
            className="tactile-btn rounded-full border-[#225C3E] bg-[#388660] px-7 py-3 text-base font-bold text-white"
          >
            返回分科工坊
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto flex min-h-screen max-w-xl flex-col gap-5 px-5 py-6">
      <header className="flex items-center justify-between">
        <button
          type="button"
          onClick={onExit}
          className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-sm font-bold text-[#68594B] hover:bg-[#F3EAD8]"
        >
          <ArrowLeft className="h-4 w-4" /> 返回
        </button>
        <button
          type="button"
          disabled={submitting}
          onClick={() => setReloadReq((r) => ({ seq: r.seq + 1, resume: false }))}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#2B241E]/25 bg-[#EBF3FA] px-3.5 py-1 text-xs font-extrabold text-[#2F72B0] hover:bg-[#DCEAF7] sm:text-sm"
        >
          <RefreshCw className="h-3.5 w-3.5" /> 换一组
        </button>
      </header>

      {loadError ? (
        <InlineRetryCard
          message={loadError}
          onRetry={() => setReloadReq((r) => ({ seq: r.seq + 1, resume: true }))}
          retryLabel="重新抽取游戏卡"
        />
      ) : !card ? (
        <div className="py-16 text-center font-bold text-[#68594B]">正在准备今日客厅游戏卡...</div>
      ) : (
        <div className="flex flex-col gap-5 rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] p-6 shadow-[0_8px_24px_rgba(43,36,30,0.08)]">
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold text-[#68594B]">
              游戏卡 {idx + 1} / {session?.steps.length ?? 3} · 约 {card.duration_minutes} 分钟
            </span>
            <TokenIllustration iconKey={card.icon_key} size={48} />
          </div>

          <h2 className="text-2xl font-extrabold text-[#2B241E]">{card.title_zh}</h2>

          <div className="rounded-2xl bg-[#FAF6EE] p-4">
            <p className="text-sm font-bold text-[#68594B]">需要随手道具：</p>
            <p className="mt-1 text-base font-semibold text-[#2B241E]">{card.props_needed_zh}</p>
          </div>

          <button
            type="button"
            onClick={() => void speakText(card.spoken_english_cue, "en-US")}
            className="flex items-center justify-center gap-3 rounded-2xl border-2 border-[#2B241E] bg-[#F6D58E] px-5 py-4 text-left font-extrabold text-[#2B241E] transition hover:bg-[#F2C86B]"
          >
            <Volume2 className="h-7 w-7 shrink-0" />
            <div>
              <div className="text-xs text-[#68594B]">
                {track === "math" ? "想听英文时再点这里" : "听英文口令，一起做动作"}
              </div>
              <div className="text-lg">{card.spoken_english_cue}</div>
            </div>
          </button>

          <div className="rounded-2xl border border-[#2B241E]/15 bg-[#FFFDF8] p-4">
            <p className="text-base leading-relaxed font-semibold text-[#2B241E]">
              {renderBoldSegments(card.parent_script_zh)}
            </p>
          </div>

          {feedback && (
            <p className="rounded-xl bg-[#F4FBF7] px-4 py-2.5 text-center font-bold text-[#388660]">
              {feedback}
            </p>
          )}

          <div className="grid grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleRecordOutcome("retry")}
              className="inline-flex items-center justify-center gap-2 rounded-2xl border-2 border-[#2B241E] bg-[#FAF6EE] py-3.5 font-bold text-[#2B241E] disabled:opacity-50"
            >
              <RefreshCw className="h-5 w-5" /> 先跳过
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleRecordOutcome("done")}
              className="inline-flex items-center justify-center gap-2 rounded-2xl border-2 border-[#2B241E] bg-[#388660] py-3.5 font-extrabold text-white disabled:opacity-50"
            >
              <CheckCircle2 className="h-5 w-5" /> 完成啦
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
