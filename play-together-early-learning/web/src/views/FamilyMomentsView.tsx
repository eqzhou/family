import { ArrowLeft, CheckCircle2, Flame, PlusCircle, Star } from "lucide-react";
import { type ReactElement, useCallback, useEffect, useRef, useState } from "react";
import { apiClient } from "../services/apiClient";
import { useChildStars } from "../services/useChildStars";
import { speakText, stopSpeaking } from "../speech/speechBridge";
import { playSuccessChime, playTapPop } from "../speech/soundEffects";
import type {
  ChildProfile,
  ChildStarSummary,
  CreateHabitReq,
  FamilyHabitItem,
  FamilyMomentsOverview,
  ResumeCursor,
} from "../types/api";
import { CelebrationBurst } from "../visualizers/CelebrationBurst";
import { ConfirmDeleteButton } from "../visualizers/ConfirmDeleteButton";
import { FamilyHabitComposer } from "../visualizers/FamilyHabitComposer";
import { InlineRetryCard } from "../visualizers/InlineRetryCard";
import { TokenIllustration } from "../visualizers/SvgIcons";

interface Props {
  child: ChildProfile;
  initialCursor?: ResumeCursor;
  starSummary?: ChildStarSummary | null;
  onBack: () => void;
}

export function FamilyMomentsView({
  child,
  starSummary,
  onBack,
}: Props): ReactElement {
  const starState = useChildStars(child.id, starSummary);
  const [overview, setOverview] = useState<FamilyMomentsOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");
  const [notesByHabit, setNotesByHabit] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [manageOpen, setManageOpen] = useState(false);
  const loadSeqRef = useRef(0);

  const loadMoments = useCallback(async () => {
    const seq = ++loadSeqRef.current;
    setLoading(true);
    setLoadError("");
    try {
      const data = await apiClient.getFamilyMoments(child.id);
      if (loadSeqRef.current !== seq) return;
      setOverview(data);
    } catch (err: unknown) {
      if (loadSeqRef.current !== seq) return;
      setLoadError(err instanceof Error ? err.message : "家庭时光加载失败，请重试");
    } finally {
      if (loadSeqRef.current === seq) setLoading(false);
    }
  }, [child.id]);

  useEffect(() => {
    void loadMoments();
    apiClient.upsertChildResumeSafe(child.id, "family_moments", {
      titleZh: "家庭时光·陪伴卡",
      subtitleZh: "全家日常陪伴打卡与小星星",
      cursor: {},
    });
    return () => {
      loadSeqRef.current += 1;
      stopSpeaking();
    };
  }, [child.id, loadMoments]);

  const handleCheckin = async (habit: FamilyHabitItem) => {
    if (busyId) return;
    setBusyId(habit.id);
    setActionError("");
    setNotice("");
    const seq = loadSeqRef.current;
    try {
      const note = (notesByHabit[habit.id] ?? habit.today_note_zh).trim();
      const res = await apiClient.checkinFamilyHabit(child.id, habit.id, note);
      if (seq !== loadSeqRef.current) return;
      setOverview(res.overview);
      setNotesByHabit((previous) => {
        const next = { ...previous };
        delete next[habit.id];
        return next;
      });
      if (res.already_checked) {
        playTapPop();
        setNotice("今天的陪伴小记已更新。");
        return;
      }
      playSuccessChime();
      const earned = res.stars_earned;
      setNotice(earned > 0 ? `陪伴打卡完成，星罐 +${earned} ⭐` : "今天的陪伴已经记下啦。");
      if (earned > 0) {
        starState.applyServerEarned(earned);
        void speakText("太棒啦！今日陪伴打卡完成，收获亮晶晶的小星星！", "zh-CN", { style: "story_zh" });
      }
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : "打卡记录失败，请稍后重试");
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateHabit = async (req: CreateHabitReq): Promise<boolean> => {
    if (busyId) return false;
    setNotice("");
    setBusyId("create");
    setActionError("");
    try {
      await apiClient.createFamilyHabit(child.id, req);
      await loadMoments();
      return true;
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : "添加陪伴约定失败");
      return false;
    } finally {
      setBusyId(null);
    }
  };

  const handleArchiveHabit = async (habitId: string) => {
    if (busyId) return;
    setNotice("");
    setBusyId(habitId);
    setActionError("");
    try {
      await apiClient.deleteFamilyHabit(child.id, habitId);
      await loadMoments();
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : "移除陪伴习惯失败");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="mx-auto flex min-h-screen max-w-4xl flex-col gap-5 px-4 pb-10 pt-3 sm:px-8 sm:pt-5">
      <CelebrationBurst burstKey={starState.burstKey} />

      <header className="sticky top-2 z-20 flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[#2B241E]/12 bg-[#FAF5EB]/92 px-3.5 py-2.5 shadow-[0_6px_20px_-8px_rgba(74,52,30,0.14)] backdrop-blur-md">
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

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            aria-expanded={manageOpen}
            onClick={() => {
              playTapPop();
              setManageOpen((v) => !v);
            }}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#2B241E]/22 bg-[#FFFDF8] px-3.5 py-1.5 text-xs font-extrabold text-[#2B241E] hover:bg-[#F3EAD8]"
          >
            <PlusCircle className="h-3.5 w-3.5 text-[#388660]" />
            {manageOpen ? "完成管理" : "管理陪伴约定"}
          </button>

          <div
            key={`star-${starState.burstKey}`}
            className={`inline-flex items-center gap-1.5 rounded-full border-2 border-[#D89216]/45 bg-[#FEF6E0] px-3.5 py-1.5 text-xs font-extrabold text-[#7D520A] ${
              starState.burstKey > 0 ? "animate-star-bump" : ""
            }`}
          >
            <Star className="h-4 w-4 fill-[#D89216] text-[#D89216]" />
            星罐 {starState.availableStars}
            {starState.sessionStars > 0 ? `（本次 +${starState.sessionStars}）` : ""}
          </div>
        </div>
      </header>

      {loadError ? (
        <InlineRetryCard message={loadError} onRetry={() => void loadMoments()} retryLabel="重新打开家庭时光" />
      ) : loading || !overview ? (
        <p className="py-12 text-center font-bold text-[#68594B]">正在铺开今日家庭陪伴卡...</p>
      ) : (
        <>
          <section className="paper-card flex flex-col gap-4 rounded-3xl bg-gradient-to-br from-[#FFF9EB] via-[#FFFDF8] to-[#F2FBF5] p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-2xl font-extrabold text-[#2B241E]">
                  {child.display_name}与爸妈的家庭时光
                </h1>
                <p className="mt-1 text-xs font-semibold text-[#68594B] sm:text-sm">
                  不看屏幕的温暖陪伴同样闪闪发光：今天已完成 {overview.today_checked_count} / {overview.total_habits} 项小约定。
                </p>
              </div>
              <div className="inline-flex items-center gap-1.5 rounded-2xl border border-[#D96B43]/35 bg-[#FFF5EE] px-3.5 py-2 text-xs font-extrabold text-[#9C441F]">
                <Flame className="h-4 w-4 text-[#D96B43]" />
                连续陪伴 {overview.streak_days} 天 · 近 7 天共 {overview.week_checkins_total} 次
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1.5 sm:gap-2.5">
              {overview.week_calendar.map((cell) => (
                <div
                  key={cell.date_iso}
                  className={`flex flex-col items-center rounded-2xl border px-1.5 py-2 text-center ${
                    cell.active
                      ? "border-[#388660]/45 bg-[#EDF9F2] text-[#225C3E]"
                      : "border-[#2B241E]/10 bg-white/80 text-[#68594B]"
                  }`}
                >
                  <span className="text-[11px] font-extrabold">{cell.weekday_zh}</span>
                  <span className="mt-1 text-xs font-extrabold">
                    {cell.active ? `★×${cell.checked_count}` : "·"}
                  </span>
                </div>
              ))}
            </div>
          </section>

          {manageOpen && (
            <FamilyHabitComposer busy={busyId !== null} onCreate={handleCreateHabit} />
          )}

          {notice && <p role="status" className="text-center font-bold text-[#225C3E]">{notice}</p>}
          {actionError && (
            <div className="rounded-2xl border-2 border-[#D96B43] bg-[#FFF5EE] px-4 py-3 text-sm font-bold text-[#D96B43]">
              {actionError}
            </div>
          )}

          <section className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {overview.habits.map((habit) => {
              const noteVal = notesByHabit[habit.id] ?? habit.today_note_zh;
              const unchanged = habit.checked_today && noteVal.trim() === habit.today_note_zh;
              const blankEdit = habit.checked_today && !!habit.today_note_zh && !noteVal.trim();
              return (
                <div
                  key={habit.id}
                  className={`paper-card flex flex-col justify-between gap-3.5 rounded-3xl border-2 p-5 transition ${
                    habit.checked_today
                      ? "border-[#388660] bg-[#EDF9F2]/90"
                      : "border-[#2B241E]/18 bg-[#FFFDF8]"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <TokenIllustration iconKey={habit.icon_key} size={58} />
                      <div>
                        <span className="rounded-full bg-[#FEF6E0] px-2.5 py-0.5 text-[11px] font-extrabold text-[#7D520A]">
                          {habit.checked_today ? "已记录" : `最多 +${habit.reward_stars} ⭐`}
                        </span>
                        <h2 className="mt-1 text-lg font-extrabold text-[#2B241E]">
                          {habit.title_zh}
                        </h2>
                        {habit.subtitle_zh && (
                          <p className="text-xs font-semibold text-[#68594B]">{habit.subtitle_zh}</p>
                        )}
                      </div>
                    </div>
                    {manageOpen && !busyId && (
                      <ConfirmDeleteButton
                        ariaLabel={`移除${habit.title_zh}`}
                        onConfirmDelete={() => void handleArchiveHabit(habit.id)}
                      />
                    )}
                  </div>

                  <div className="flex flex-col gap-2">
                    <input
                      type="text"
                      maxLength={120}
                      aria-label={`${habit.title_zh}的陪伴小记`}
                      disabled={busyId === habit.id}
                      value={noteVal}
                      onChange={(e) =>
                        setNotesByHabit((prev) => ({ ...prev, [habit.id]: e.target.value }))
                      }
                      placeholder="写句今日陪伴小记（可选，如：读了小熊树屋）"
                      className="rounded-xl border border-[#2B241E]/18 bg-white/90 px-3 py-1.5 text-xs font-semibold text-[#2B241E]"
                    />
                    <button
                      type="button"
                      disabled={busyId !== null || unchanged || blankEdit}
                      onClick={() => void handleCheckin(habit)}
                      className={`tactile-btn inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-extrabold transition ${
                        habit.checked_today
                          ? "border-[#388660] bg-white text-[#225C3E]"
                          : "border-[#2B241E] bg-[#388660] text-white"
                      }`}
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      {busyId === habit.id ? "正在保存…" : blankEdit ? "小记不能为空，原记录仍保留" : habit.checked_today
                        ? noteVal.trim() !== habit.today_note_zh
                          ? "更新今日小记"
                          : "今日已陪伴打卡 ✨"
                        : `一起完成打卡（最多 +${habit.reward_stars} ⭐）`}
                    </button>
                  </div>
                </div>
              );
            })}
          </section>
        </>
      )}
    </div>
  );
}
