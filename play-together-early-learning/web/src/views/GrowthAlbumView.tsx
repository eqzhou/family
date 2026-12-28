import { ArrowLeft, PlusCircle, Printer, Ruler, Search, Sparkles, Star } from "lucide-react";
import { type ReactElement, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { apiClient } from "../services/apiClient";
import { useStudioResumeTab } from "../services/useStudioResumeTab";
import { useChildStars } from "../services/useChildStars";
import { stopSpeaking } from "../speech/speechBridge";
import { playSuccessChime, playTapPop } from "../speech/soundEffects";
import type { ChildProfile, ChildStarSummary, ResumeCursor } from "../types/api";
import type {
  CreateMilestoneReq,
  GrowthAlbumResponse,
  MilestoneCategory,
  TimelineEntry,
  UpdateMilestoneReq,
} from "../types/companion";
import { CelebrationBurst } from "../visualizers/CelebrationBurst";
import { GrowthMilestoneComposer, type MilestoneEditSeed } from "../visualizers/GrowthMilestoneComposer";
import { BodyGrowthChart } from "../visualizers/growth/BodyGrowthChart";
import { GrowthLightboxModal } from "../visualizers/growth/GrowthLightboxModal";
import { GrowthPrintPreview } from "../visualizers/growth/GrowthPrintPreview";
import { GrowthTimelineItem } from "../visualizers/growth/GrowthTimelineItem";
import { GrowthYearReviewModal } from "../visualizers/growth/GrowthYearReviewModal";
import { InlineRetryCard } from "../visualizers/InlineRetryCard";
import { TokenIllustration } from "../visualizers/SvgIcons";

interface Props {
  child: ChildProfile;
  initialCursor?: ResumeCursor;
  starSummary?: ChildStarSummary | null;
  onBack: () => void;
  onOpenStorybook: (bookId: string, isBedtime?: boolean) => void;
}

type AlbumFilter = "all" | "milestone" | "artwork" | "storybook" | "achievement" | "family_moment";

const FILTERS: Array<{ id: AlbumFilter; label: string }> = [
  { id: "all", label: "全部足迹" },
  { id: "milestone", label: "成长里程碑" },
  { id: "family_moment", label: "家庭高光" },
  { id: "artwork", label: "神笔画作" },
  { id: "storybook", label: "原创绘本" },
  { id: "achievement", label: "勋章与心愿" },
];

const BADGE_TO_CATEGORY: Record<string, MilestoneCategory> = {
  第一次突破: "first_time",
  童言暖语: "quote",
  身高体重: "body_growth",
  亲子出游: "outing",
  闪光时刻: "proud_moment",
};

const PAGE_SIZE = 30;

export function GrowthAlbumView({
  child, initialCursor, starSummary, onBack, onOpenStorybook,
}: Props): ReactElement {
  const starState = useChildStars(child.id, starSummary);
  const [album, setAlbum] = useState<GrowthAlbumResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [queryText, setQueryText] = useState("");
  const [monthFilter, setMonthFilter] = useState("");
  const [filter, setFilter] = useStudioResumeTab<AlbumFilter>({
    childId: child.id, studio: "growth_album", titleZh: "小脚印·成长册",
    validTabs: FILTERS.map((e) => e.id), defaultTab: "all", initialCursor,
    formatSubtitle: (tab) => FILTERS.find((e) => e.id === tab)?.label ?? "全部足迹",
  });
  const [composerOpen, setComposerOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<MilestoneEditSeed | null>(null);
  const [chartOpen, setChartOpen] = useState(false);
  const [printOpen, setPrintOpen] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [lightbox, setLightbox] = useState<{ entry: TimelineEntry; photoIdx: number } | null>(null);
  const [saving, setSaving] = useState(false);
  const loadSeqRef = useRef(0);

  const loadAlbum = useCallback(async (opts?: { appendOffset?: number }) => {
    const seq = ++loadSeqRef.current;
    const isAppend = Boolean(opts?.appendOffset && opts.appendOffset > 0);
    if (isAppend) setLoadingMore(true); else { setLoading(true); setLoadError(""); }
    try {
      const data = await apiClient.getGrowthAlbum(child.id, {
        q: queryText, month: monthFilter, kind: filter,
        offset: opts?.appendOffset ?? 0, limit: PAGE_SIZE,
      });
      if (loadSeqRef.current !== seq) return;
      setAlbum((prev) => isAppend && prev ? { ...data, entries: [...prev.entries, ...data.entries] } : data);
    } catch (err: unknown) {
      if (loadSeqRef.current !== seq) return;
      setLoadError(err instanceof Error ? err.message : "成长册加载失败，请重试");
    } finally {
      if (loadSeqRef.current === seq) { setLoading(false); setLoadingMore(false); }
    }
  }, [child.id, filter, monthFilter, queryText]);

  useEffect(() => {
    void loadAlbum();
    return () => { loadSeqRef.current += 1; stopSpeaking(); };
  }, [loadAlbum]);

  const handleCreateMilestone = async (req: CreateMilestoneReq): Promise<boolean> => {
    setSaving(true); setActionError("");
    try {
      const res = await apiClient.createGrowthMilestone(child.id, req);
      playSuccessChime();
      if (res.stars_earned > 0) starState.applyServerEarned(res.stars_earned);
      setComposerOpen(false);
      await loadAlbum();
      return true;
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : "保存成长记录失败");
      return false;
    } finally { setSaving(false); }
  };

  const handleUpdateMilestone = async (milestoneId: string, req: UpdateMilestoneReq): Promise<boolean> => {
    setSaving(true); setActionError("");
    try {
      await apiClient.updateGrowthMilestone(child.id, milestoneId, req);
      playSuccessChime();
      setEditTarget(null); setComposerOpen(false);
      await loadAlbum();
      return true;
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : "更新成长记录失败");
      return false;
    } finally { setSaving(false); }
  };

  const handleDeleteMilestone = async (milestoneId: string) => {
    setActionError("");
    try {
      await apiClient.deleteGrowthMilestone(child.id, milestoneId);
      await loadAlbum();
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : "删除成长记录失败");
    }
  };

  const openEditFromEntry = (entry: TimelineEntry) => {
    if (!entry.milestone_id) return;
    const noteClean = entry.subtitle_zh.replace(/(身高\s[\d.]+\scm|体重\s[\d.]+\skg|📍\s[^·]+)\s*·?\s*/g, "").trim();
    setEditTarget({
      id: entry.milestone_id,
      category: BADGE_TO_CATEGORY[entry.badge_zh] ?? "proud_moment",
      title_zh: entry.title_zh,
      note_zh: noteClean,
      happened_date: entry.occurred_date,
      icon_key: entry.icon_key,
      height_cm: entry.height_cm,
      weight_kg: entry.weight_kg,
      media_urls: entry.media_urls ?? (entry.image_url ? [entry.image_url] : []),
      audio_url: entry.audio_url ?? "",
      location_zh: entry.location_zh ?? "",
    });
    setComposerOpen(true);
  };

  const groupedEntries = useMemo(() => {
    const groups: Array<{ monthKey: string; label: string; items: TimelineEntry[] }> = [];
    for (const entry of album?.entries ?? []) {
      const key = entry.occurred_date.slice(0, 7);
      const existing = groups[groups.length - 1];
      if (existing && existing.monthKey === key) existing.items.push(entry);
      else {
        const [y, m] = key.split("-");
        groups.push({ monthKey: key, label: y && m ? `${Number(y)} 年 ${Number(m)} 月` : key, items: [entry] });
      }
    }
    return groups;
  }, [album?.entries]);

  const body = album?.body_growth;
  return (
    <div className="mx-auto flex min-h-screen max-w-4xl flex-col gap-5 px-4 pb-10 pt-3 sm:px-8 sm:pt-5">
      <CelebrationBurst burstKey={starState.burstKey} />
      <header className="no-print sticky top-2 z-20 flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[#2B241E]/12 bg-[#FAF5EB]/92 px-3.5 py-2.5 shadow-[0_6px_20px_-8px_rgba(74,52,30,0.14)] backdrop-blur-md">
        <button type="button" onClick={() => { playTapPop(); stopSpeaking(); onBack(); }}
          className="tactile-btn inline-flex items-center gap-1.5 rounded-xl border-[#2B241E]/22 bg-[#FFFDF8] px-3.5 py-1.5 text-sm font-extrabold text-[#2B241E]">
          <ArrowLeft className="h-4 w-4" /> 工坊
        </button>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => { playTapPop(); setEditTarget(null); setComposerOpen((o) => !o); }}
            className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#2B241E] bg-[#F6D58E] px-3.5 py-1.5 text-xs font-extrabold text-[#2B241E]">
            <PlusCircle className="h-4 w-4" /> {composerOpen && !editTarget ? "收起记录板" : "记新脚印"}
          </button>
          <button type="button" onClick={() => setChartOpen((v) => !v)}
            className="inline-flex items-center gap-1 rounded-full border border-[#2B241E]/20 bg-[#EDF9F2] px-3 py-1.5 text-xs font-extrabold text-[#225C3E]">
            <Ruler className="h-3.5 w-3.5" /> 成长曲线
          </button>
          <button type="button" onClick={() => setReviewOpen(true)} disabled={!album}
            className="inline-flex items-center gap-1 rounded-full border border-[#2B241E]/20 bg-[#FFFDF8] px-3 py-1.5 text-xs font-extrabold text-[#43372C] disabled:opacity-50">
            <Sparkles className="h-3.5 w-3.5 text-[#D89216]" /> 回顾卡
          </button>
          <button type="button" onClick={() => setPrintOpen(true)} disabled={!album}
            className="inline-flex items-center gap-1 rounded-full border border-[#2B241E]/20 bg-[#FFFDF8] px-3 py-1.5 text-xs font-extrabold text-[#43372C] disabled:opacity-50">
            <Printer className="h-3.5 w-3.5" /> 纪念册打印
          </button>
          <div key={`star-${starState.burstKey}`}
            className={`inline-flex items-center gap-1.5 rounded-full border-2 border-[#D89216]/45 bg-[#FEF6E0] px-3.5 py-1.5 text-xs font-extrabold text-[#7D520A] ${starState.burstKey > 0 ? "animate-star-bump" : ""}`}>
            <Star className="h-4 w-4 fill-[#D89216] text-[#D89216]" /> 星罐 {starState.availableStars}
          </div>
        </div>
      </header>

      <section className="paper-card flex flex-col gap-4 rounded-3xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold text-[#2B241E]">{child.display_name}的小脚印 · 成长相册</h1>
            <p className="mt-1 text-xs font-semibold text-[#68594B]">自动汇总画作、绘本、技能勋章、家庭时光高光与多图童声里程碑。</p>
          </div>
          {body && (body.latest_height_cm !== null || body.latest_weight_kg !== null) && (
            <button type="button" onClick={() => setChartOpen(true)}
              className="inline-flex items-center gap-2 rounded-2xl border border-[#388660]/35 bg-[#EDF9F2] px-3.5 py-2 text-xs font-extrabold text-[#225C3E]">
              <Ruler className="h-4 w-4" />
              <span>{body.latest_height_cm !== null ? `${body.latest_height_cm} cm` : ""}{body.latest_height_cm !== null && body.latest_weight_kg !== null ? " · " : ""}{body.latest_weight_kg !== null ? `${body.latest_weight_kg} kg` : ""}</span>
            </button>
          )}
        </div>
        {album && (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            <div className="rounded-2xl bg-[#FAF6EE] px-3 py-2"><p className="text-[11px] font-bold text-[#68594B]">成长里程碑</p><p className="text-base font-extrabold">{album.milestone_count} 条</p></div>
            <div className="rounded-2xl bg-[#FAF6EE] px-3 py-2"><p className="text-[11px] font-bold text-[#68594B]">家庭高光</p><p className="text-base font-extrabold">{album.family_moment_count ?? 0} 条</p></div>
            <div className="rounded-2xl bg-[#FAF6EE] px-3 py-2"><p className="text-[11px] font-bold text-[#68594B]">神笔画作</p><p className="text-base font-extrabold">{album.artwork_count} 幅</p></div>
            <div className="rounded-2xl bg-[#FAF6EE] px-3 py-2"><p className="text-[11px] font-bold text-[#68594B]">绘本晚安书</p><p className="text-base font-extrabold">{album.storybook_count} 本</p></div>
            <div className="rounded-2xl bg-[#FAF6EE] px-3 py-2"><p className="text-[11px] font-bold text-[#68594B]">点亮技能</p><p className="text-base font-extrabold">{album.mastered_skill_count} 项</p></div>
          </div>
        )}
      </section>

      {chartOpen && album && <BodyGrowthChart snapshot={album.body_growth} childName={child.display_name} />}
      {composerOpen && (
        <GrowthMilestoneComposer
          childId={child.id} busy={saving} editTarget={editTarget}
          onCancelEdit={() => { setEditTarget(null); setComposerOpen(false); }}
          onSubmit={handleCreateMilestone} onUpdate={handleUpdateMilestone}
        />
      )}
      {actionError && <div className="rounded-2xl border-2 border-[#D96B43] bg-[#FFF5EE] px-4 py-3 text-sm font-bold text-[#D96B43]">{actionError}</div>}

      <div className="no-print flex flex-col gap-2.5">
        <nav className="flex flex-wrap gap-2">
          {FILTERS.map((f) => (
            <button key={f.id} type="button" aria-pressed={filter === f.id}
              onClick={() => { playTapPop(); setFilter(f.id); }}
              className={`rounded-full border-2 px-3.5 py-1 text-xs font-extrabold ${filter === f.id ? "border-[#2B241E] bg-[#F6D58E] text-[#2B241E]" : "border-[#2B241E]/18 bg-[#FFFDF8] text-[#68594B]"}`}>
              {f.label}
            </button>
          ))}
        </nav>
        <div className="flex flex-wrap items-center gap-2">
          <label className="relative min-w-[180px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#7A6B5C]" />
            <input type="search" value={queryText} onChange={(e) => setQueryText(e.target.value)}
              placeholder="搜索标题、地点或回忆关键词..."
              className="w-full rounded-xl border border-[#2B241E]/20 bg-[#FFFDF8] py-2 pl-9 pr-3 text-xs font-semibold" />
          </label>
          <select aria-label="按月份筛选" value={monthFilter} onChange={(e) => setMonthFilter(e.target.value)}
            className="rounded-xl border border-[#2B241E]/20 bg-[#FFFDF8] px-3 py-2 text-xs font-extrabold">
            <option value="">全部月份</option>
            {(album?.months ?? []).map((m) => (
              <option key={m.month_key} value={m.month_key}>{m.label_zh}（{m.entry_count}）</option>
            ))}
          </select>
        </div>
      </div>

      {loadError ? (
        <InlineRetryCard message={loadError} onRetry={() => void loadAlbum()} retryLabel="重新翻开成长册" />
      ) : loading ? (
        <p className="py-12 text-center font-bold text-[#68594B]">正在整理宝贝的成长脚印...</p>
      ) : groupedEntries.length === 0 ? (
        <section className="paper-card flex flex-col items-center gap-3 rounded-3xl p-10 text-center">
          <TokenIllustration iconKey="trophy_crown" size={72} />
          <p className="text-sm font-extrabold text-[#2B241E]">当前筛选下暂无足迹，试试切换条件或记一个新脚印吧！</p>
        </section>
      ) : (
        <div className="flex flex-col gap-6">
          {groupedEntries.map((group) => (
            <section key={group.monthKey} className="flex flex-col gap-3">
              <h2 className="px-1 text-sm font-extrabold text-[#7D520A]">{group.label}</h2>
              <ol className="relative flex flex-col gap-4 border-l-2 border-dashed border-[#D89216]/45 pl-5">
                {group.items.map((entry) => (
                  <GrowthTimelineItem
                    key={entry.id} entry={entry}
                    onOpenLightbox={(en, idx = 0) => setLightbox({ entry: en, photoIdx: idx })}
                    child={child} onOpenStorybook={onOpenStorybook}
                    onEditMilestone={openEditFromEntry}
                    onDeleteMilestone={(id) => void handleDeleteMilestone(id)}
                  />
                ))}
              </ol>
            </section>
          ))}
          {album?.has_more && (
            <button type="button" disabled={loadingMore}
              onClick={() => void loadAlbum({ appendOffset: album.entries.length })}
              className="no-print self-center rounded-full border-2 border-[#2B241E] bg-[#FFFDF8] px-6 py-2 text-xs font-extrabold hover:bg-[#F6D58E] disabled:opacity-50">
              {loadingMore ? "加载中…" : `加载更多（已显示 ${album.entries.length} / ${album.total_filtered_entries ?? album.total_entries}）`}
            </button>
          )}
        </div>
      )}

      {lightbox && <GrowthLightboxModal entry={lightbox.entry} initialPhotoIndex={lightbox.photoIdx} onClose={() => setLightbox(null)} />}
      {printOpen && album && <GrowthPrintPreview album={album} onClose={() => setPrintOpen(false)} />}
      {reviewOpen && album && <GrowthYearReviewModal album={album} onClose={() => setReviewOpen(false)} />}
    </div>
  );
}
