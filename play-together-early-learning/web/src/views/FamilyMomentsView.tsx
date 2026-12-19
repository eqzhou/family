import { ArrowLeft, Award, CalendarDays, Flame, PlusCircle, Star, Users } from "lucide-react";
import { type ReactElement, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { apiClient } from "../services/apiClient";
import { useChildStars } from "../services/useChildStars";
import { speakText, stopSpeaking } from "../speech/speechBridge";
import { playSuccessChime, playTapPop } from "../speech/soundEffects";
import type { ChildProfile, ChildStarSummary, ResumeCursor } from "../types/api";
import type {
  CheckinHabitReqPayload,
  CreateHabitReq,
  FamilyHabitItem,
  FamilyMomentsOverview,
  HabitTimeOfDay,
  UpdateHabitReq,
} from "../types/companion";
import { CelebrationBurst } from "../visualizers/CelebrationBurst";
import { FamilyHabitComposer } from "../visualizers/FamilyHabitComposer";
import { FamilyBatchCheckinModal } from "../visualizers/family/FamilyBatchCheckinModal";
import { FamilyHabitCard } from "../visualizers/family/FamilyHabitCard";
import { FamilyHabitManageCard } from "../visualizers/family/FamilyHabitManageCard";
import { FamilyHistoryWall } from "../visualizers/family/FamilyHistoryWall";
import { TIME_OF_DAY_LABELS } from "../visualizers/family/familyMeta";
import { InlineRetryCard } from "../visualizers/InlineRetryCard";

interface Props {
  child: ChildProfile;
  siblings?: ChildProfile[];
  initialCursor?: ResumeCursor;
  starSummary?: ChildStarSummary | null;
  onBack: () => void;
}

const TIME_ORDER: HabitTimeOfDay[] = ["morning", "after_school", "bedtime", "any"];

export function FamilyMomentsView({
  child, siblings = [], starSummary, onBack,
}: Props): ReactElement {
  const starState = useChildStars(child.id, starSummary);
  const [overview, setOverview] = useState<FamilyMomentsOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [viewMode, setViewMode] = useState<"checkin" | "history">("checkin");
  const [dayMode, setDayMode] = useState<"today" | "yesterday">("today");
  const [manageOpen, setManageOpen] = useState(false);
  const [batchOpen, setBatchOpen] = useState(false);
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
      titleZh: "家庭时光·陪伴卡", subtitleZh: "全家日常陪伴打卡与回忆墙", cursor: {},
    });
    return () => { loadSeqRef.current += 1; stopSpeaking(); };
  }, [child.id, loadMoments]);

  const handleCheckin = async (payload: CheckinHabitReqPayload) => {
    if (busy) return;
    setBusy(true); setActionError(""); setNotice("");
    try {
      const res = await apiClient.checkinFamilyHabit(child.id, payload);
      setOverview(res.overview);
      if (res.already_checked) {
        playTapPop();
        setNotice(payload.clear_note ? "已清空小记。" : "陪伴记录已更新。");
      } else {
        playSuccessChime();
        if (res.stars_earned > 0) {
          starState.applyServerEarned(res.stars_earned);
          void speakText("太棒啦！陪伴打卡完成，收获亮晶晶的小星星！", "zh-CN", { style: "story_zh" });
        }
        setNotice(res.stars_earned > 0 ? `打卡完成，星罐 +${res.stars_earned} ⭐` : "已记下这段温暖陪伴。");
      }
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : "打卡失败，请稍后重试");
    } finally { setBusy(false); }
  };

  const handleRevokeToday = async (habitId: string) => {
    if (busy || !overview) return;
    setBusy(true); setActionError(""); setNotice("");
    try {
      const res = await apiClient.revokeFamilyCheckin(child.id, habitId, overview.today_iso);
      setOverview(res.overview);
      if (res.stars_reverted > 0) void starState.refreshStars(0);
      setNotice(res.stars_reverted > 0 ? `已撤销误点，星罐已原子回退 ${res.stars_reverted} ⭐` : "已撤销今日打卡记录。");
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : "撤销打卡失败");
    } finally { setBusy(false); }
  };

  const runManage = async (fn: () => Promise<unknown>, fallbackErr: string, okMsg?: string): Promise<boolean> => {
    if (busy) return false;
    setBusy(true); setActionError(""); if (okMsg) setNotice("");
    try {
      await fn();
      await loadMoments();
      if (okMsg) setNotice(okMsg);
      return true;
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : fallbackErr);
      return false;
    } finally { setBusy(false); }
  };

  const groupedHabits = useMemo(() => {
    const groups = new Map<HabitTimeOfDay, FamilyHabitItem[]>();
    for (const h of overview?.habits ?? []) {
      const key = h.time_of_day ?? "any";
      const list = groups.get(key) ?? [];
      list.push(h);
      groups.set(key, list);
    }
    return TIME_ORDER.map((k) => ({ key: k, label: TIME_OF_DAY_LABELS[k], items: groups.get(k) ?? [] }))
      .filter((g) => g.items.length > 0);
  }, [overview?.habits]);

  const targetDateIso = overview ? (dayMode === "today" ? overview.today_iso : (overview.yesterday_iso || overview.today_iso)) : "";
  const goal = overview?.weekly_goal;
  const goalPct = goal ? Math.min(100, Math.round((goal.current_checkins / Math.max(1, goal.target_checkins)) * 100)) : 0;

  return (
    <div className="mx-auto flex min-h-screen max-w-4xl flex-col gap-5 px-4 pb-10 pt-3 sm:px-8 sm:pt-5">
      <CelebrationBurst burstKey={starState.burstKey} />
      <header className="sticky top-2 z-20 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#2B241E]/12 bg-[#FAF5EB]/92 px-3.5 py-2.5 shadow-[0_6px_20px_-8px_rgba(74,52,30,0.14)] backdrop-blur-md">
        <button type="button" onClick={() => { playTapPop(); stopSpeaking(); onBack(); }}
          className="tactile-btn inline-flex items-center gap-1.5 rounded-xl border-[#2B241E]/22 bg-[#FFFDF8] px-3.5 py-1.5 text-sm font-extrabold text-[#2B241E]">
          <ArrowLeft className="h-4 w-4" /> 工坊
        </button>
        <div className="flex flex-wrap items-center gap-2">
          {siblings.length >= 2 && (
            <button type="button" onClick={() => setBatchOpen(true)}
              className="inline-flex items-center gap-1 rounded-full border border-[#388660]/40 bg-[#EDF9F2] px-3 py-1.5 text-xs font-extrabold text-[#225C3E]">
              <Users className="h-3.5 w-3.5" /> 多孩打卡
            </button>
          )}
          <button type="button" onClick={() => setViewMode((v) => (v === "checkin" ? "history" : "checkin"))}
            className="inline-flex items-center gap-1 rounded-full border border-[#2B241E]/22 bg-[#FFFDF8] px-3 py-1.5 text-xs font-extrabold text-[#2B241E]">
            <CalendarDays className="h-3.5 w-3.5 text-[#D89216]" />
            {viewMode === "checkin" ? "回忆墙月历" : "返回打卡"}
          </button>
          <button type="button" aria-expanded={manageOpen} onClick={() => { setViewMode("checkin"); setManageOpen((v) => !v); }}
            className="inline-flex items-center gap-1 rounded-full border border-[#2B241E]/22 bg-[#FFFDF8] px-3 py-1.5 text-xs font-extrabold text-[#2B241E]">
            <PlusCircle className="h-3.5 w-3.5 text-[#388660]" />
            {manageOpen ? "完成管理" : "管理习惯"}
          </button>
          <div key={`star-${starState.burstKey}`}
            className={`inline-flex items-center gap-1.5 rounded-full border-2 border-[#D89216]/45 bg-[#FEF6E0] px-3.5 py-1.5 text-xs font-extrabold text-[#7D520A] ${starState.burstKey > 0 ? "animate-star-bump" : ""}`}>
            <Star className="h-4 w-4 fill-[#D89216] text-[#D89216]" /> 星罐 {starState.availableStars}
          </div>
        </div>
      </header>

      {loadError ? (
        <InlineRetryCard message={loadError} onRetry={() => void loadMoments()} retryLabel="重新打开家庭时光" />
      ) : loading || !overview ? (
        <p className="py-12 text-center font-bold text-[#68594B]">正在铺开家庭陪伴卡...</p>
      ) : (
        <>
          <section className="paper-card flex flex-col gap-4 rounded-3xl bg-gradient-to-br from-[#FFF9EB] via-[#FFFDF8] to-[#F2FBF5] p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-2xl font-extrabold text-[#2B241E]">{child.display_name}与爸妈的家庭时光</h1>
                <p className="mt-1 text-xs font-semibold text-[#68594B]">
                  今日已完成 {overview.today_checked_count} / {overview.total_habits} 项陪伴约定。
                </p>
              </div>
              <div className="inline-flex items-center gap-1.5 rounded-2xl border border-[#D96B43]/35 bg-[#FFF5EE] px-3.5 py-2 text-xs font-extrabold text-[#9C441F]">
                <Flame className="h-4 w-4 text-[#D96B43]" />
                连续 {overview.streak_days} 天 · 近 7 天 {overview.week_checkins_total} 次
              </div>
            </div>

            {goal && (
              <div className="rounded-2xl border border-[#388660]/25 bg-white/85 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-extrabold">
                  <span className="text-[#225C3E]">本周全家共同陪伴目标</span>
                  <span className="text-[#2B241E]">
                    {goal.current_checkins} / {goal.target_checkins} 次 {goal.completed ? "🎉 已达成" : ""}
                  </span>
                </div>
                <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-[#EDF9F2]">
                  <div className="h-full rounded-full bg-[#388660] transition-all" style={{ width: `${goalPct}%` }} />
                </div>
              </div>
            )}

            {overview.badges && overview.badges.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {overview.badges.map((b) => (
                  <span key={b.days}
                    className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-[11px] font-extrabold ${b.unlocked ? "border-[#D89216] bg-[#FEF6E0] text-[#7D520A]" : "border-[#2B241E]/12 bg-white text-[#7A6B5C]"}`}>
                    <Award className="h-3.5 w-3.5" /> {b.title_zh}（{b.progress}/{b.days} 天）
                  </span>
                ))}
              </div>
            )}

            <div className="grid grid-cols-7 gap-1.5 sm:gap-2.5">
              {overview.week_calendar.map((cell) => (
                <button key={cell.date_iso} type="button" onClick={() => setViewMode("history")}
                  className={`flex flex-col items-center rounded-2xl border px-1.5 py-2 text-center ${cell.active ? "border-[#388660]/45 bg-[#EDF9F2] text-[#225C3E]" : "border-[#2B241E]/10 bg-white/80 text-[#68594B]"}`}>
                  <span className="text-[11px] font-extrabold">{cell.weekday_zh}</span>
                  <span className="mt-1 text-xs font-extrabold">{cell.active ? `★×${cell.checked_count}` : "·"}</span>
                </button>
              ))}
            </div>
          </section>

          {notice && <p role="status" className="text-center text-sm font-bold text-[#225C3E]">{notice}</p>}
          {actionError && <div className="rounded-2xl border-2 border-[#D96B43] bg-[#FFF5EE] px-4 py-3 text-sm font-bold text-[#D96B43]">{actionError}</div>}

          {viewMode === "history" ? (
            <FamilyHistoryWall childId={child.id} initialMonth={overview.today_iso} />
          ) : (
            <>
              {manageOpen && (
                <>
                  <FamilyHabitComposer
                    busy={busy} templates={overview.habit_templates ?? []}
                    onCreate={(req: CreateHabitReq) => runManage(() => apiClient.createFamilyHabit(child.id, req), "添加陪伴约定失败", "已添加新陪伴约定。")}
                  />
                  <FamilyHabitManageCard
                    habits={overview.habits} archivedHabits={overview.archived_habits ?? []} busy={busy}
                    onUpdate={async (id, req: UpdateHabitReq) => { await runManage(() => apiClient.updateFamilyHabit(child.id, id, req), "编辑失败", "已更新习惯设置。"); }}
                    onReorder={async (ids) => { await runManage(() => apiClient.reorderFamilyHabits(child.id, ids), "排序失败"); }}
                    onArchive={async (id) => { await runManage(() => apiClient.deleteFamilyHabit(child.id, id), "归档失败", "已移入回收站。"); }}
                    onRestore={async (id) => { await runManage(() => apiClient.restoreFamilyHabit(child.id, id), "恢复失败", "已恢复启用。"); }}
                  />
                </>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex rounded-xl border border-[#2B241E]/18 bg-[#FAF6EE] p-1 text-xs font-extrabold">
                  <button type="button" aria-pressed={dayMode === "today"} onClick={() => setDayMode("today")}
                    className={`rounded-lg px-3.5 py-1.5 ${dayMode === "today" ? "bg-[#FFFDF8] text-[#2B241E] shadow-xs" : "text-[#68594B]"}`}>
                    今日打卡（{overview.today_iso.slice(5)}）
                  </button>
                  <button type="button" aria-pressed={dayMode === "yesterday"} onClick={() => setDayMode("yesterday")}
                    className={`rounded-lg px-3.5 py-1.5 ${dayMode === "yesterday" ? "bg-[#FFFDF8] text-[#2B241E] shadow-xs" : "text-[#68594B]"}`}>
                    24h 补签昨日（{(overview.yesterday_iso || "").slice(5)}）
                  </button>
                </div>
              </div>

              <div className="flex flex-col gap-5">
                {groupedHabits.map((group) => (
                  <section key={group.key} className="flex flex-col gap-2.5">
                    <h2 className="px-1 text-sm font-extrabold text-[#68594B]">{group.label}</h2>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      {group.items.map((habit) => (
                        <FamilyHabitCard
                          key={`${habit.id}-${dayMode}`} childId={child.id} habit={habit}
                          mode={dayMode} targetDateIso={targetDateIso} busy={busy}
                          onCheckin={handleCheckin} onRevokeToday={handleRevokeToday}
                        />
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            </>
          )}
        </>
      )}

      {batchOpen && siblings.length >= 2 && (
        <FamilyBatchCheckinModal
          siblings={siblings}
          onClose={() => setBatchOpen(false)}
          onCompleted={(earned) => {
            setBatchOpen(false);
            playSuccessChime();
            setNotice(earned > 0 ? `多孩协同打卡完成，全家共收获 +${earned} ⭐` : "多孩打卡已更新。");
            void starState.refreshStars(0);
            void loadMoments();
          }}
        />
      )}
    </div>
  );
}
