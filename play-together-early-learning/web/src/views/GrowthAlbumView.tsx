import { ArrowLeft, BookOpen, PlusCircle, Printer, Ruler, Star, Volume2 } from "lucide-react";
import { type ReactElement, useCallback, useEffect, useRef, useState } from "react";
import { apiClient } from "../services/apiClient";
import { useStudioResumeTab } from "../services/useStudioResumeTab";
import { useChildStars } from "../services/useChildStars";
import { speakText, stopSpeaking } from "../speech/speechBridge";
import { playSuccessChime, playTapPop } from "../speech/soundEffects";
import type {
  ChildProfile,
  ChildStarSummary,
  CreateMilestoneReq,
  GrowthAlbumResponse,
  ResumeCursor,
  TimelineEntry,
} from "../types/api";
import { CelebrationBurst } from "../visualizers/CelebrationBurst";
import { ConfirmDeleteButton } from "../visualizers/ConfirmDeleteButton";
import { GrowthMilestoneComposer } from "../visualizers/GrowthMilestoneComposer";
import { InlineRetryCard } from "../visualizers/InlineRetryCard";
import { TokenIllustration } from "../visualizers/SvgIcons";

interface Props {
  child: ChildProfile;
  initialCursor?: ResumeCursor;
  starSummary?: ChildStarSummary | null;
  onBack: () => void;
  onOpenStorybook: (bookId: string) => void;
}

type AlbumFilter = "all" | "milestone" | "artwork" | "storybook" | "achievement";

const FILTERS: Array<{ id: AlbumFilter; label: string }> = [
  { id: "all", label: "全部足迹" },
  { id: "milestone", label: "成长里程碑" },
  { id: "artwork", label: "神笔画作" },
  { id: "storybook", label: "原创绘本" },
  { id: "achievement", label: "勋章与心愿" },
];

export function GrowthAlbumView({
  child,
  initialCursor,
  starSummary,
  onBack,
  onOpenStorybook,
}: Props): ReactElement {
  const starState = useChildStars(child.id, starSummary);
  const [album, setAlbum] = useState<GrowthAlbumResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [filter, setFilter] = useStudioResumeTab<AlbumFilter>({
    childId: child.id,
    studio: "growth_album",
    titleZh: "小脚印·成长册",
    validTabs: FILTERS.map((entry) => entry.id),
    defaultTab: "all",
    initialCursor,
    formatSubtitle: (tab) => FILTERS.find((entry) => entry.id === tab)?.label ?? "全部足迹",
  });
  const [composerOpen, setComposerOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const loadSeqRef = useRef(0);

  const loadAlbum = useCallback(async () => {
    const seq = ++loadSeqRef.current;
    setLoading(true);
    setLoadError("");
    try {
      const data = await apiClient.getGrowthAlbum(child.id);
      if (loadSeqRef.current !== seq) return;
      setAlbum(data);
    } catch (err: unknown) {
      if (loadSeqRef.current !== seq) return;
      setLoadError(err instanceof Error ? err.message : "成长册加载失败，请重试");
    } finally {
      if (loadSeqRef.current === seq) setLoading(false);
    }
  }, [child.id]);

  useEffect(() => {
    void loadAlbum();
    return () => {
      loadSeqRef.current += 1;
      stopSpeaking();
    };
  }, [child.id, loadAlbum]);

  const handleCreateMilestone = async (req: CreateMilestoneReq): Promise<boolean> => {
    setSaving(true);
    setActionError("");
    try {
      const res = await apiClient.createGrowthMilestone(child.id, req);
      playSuccessChime();
      if (res.stars_earned > 0) starState.applyServerEarned(res.stars_earned);
      setComposerOpen(false);
      if (filter !== "all") setFilter("milestone");
      await loadAlbum();
      return true;
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : "保存成长记录失败");
      return false;
    } finally {
      setSaving(false);
    }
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

  const matchEntry = (entry: TimelineEntry): boolean => {
    if (filter === "all") return true;
    if (filter === "achievement") {
      return entry.kind === "skill_badge" || entry.kind === "wish_redeemed";
    }
    return entry.kind === filter;
  };

  const visibleEntries = (album?.entries ?? []).filter(matchEntry);
  const body = album?.body_growth;

  return (
    <div className="mx-auto flex min-h-screen max-w-4xl flex-col gap-5 px-4 pb-10 pt-3 sm:px-8 sm:pt-5">
      <CelebrationBurst burstKey={starState.burstKey} />

      <header className="no-print sticky top-2 z-20 flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[#2B241E]/12 bg-[#FAF5EB]/92 px-3.5 py-2.5 shadow-[0_6px_20px_-8px_rgba(74,52,30,0.14)] backdrop-blur-md">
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
            onClick={() => {
              playTapPop();
              setComposerOpen((open) => !open);
            }}
            className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#2B241E] bg-[#F6D58E] px-3.5 py-1.5 text-xs font-extrabold text-[#2B241E]"
          >
            <PlusCircle className="h-4 w-4" />
            {composerOpen ? "收起记录板" : "记一个新脚印"}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1 rounded-full border border-[#2B241E]/20 bg-[#FFFDF8] px-3 py-1.5 text-xs font-extrabold text-[#43372C]"
          >
            <Printer className="h-3.5 w-3.5" /> 打印纪念册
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

      <section className="paper-card flex flex-col gap-4 rounded-3xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold text-[#2B241E]">
              {child.display_name}的小脚印 · 成长时间轴相册
            </h1>
            <p className="mt-1 text-xs font-semibold text-[#68594B] sm:text-sm">
              自动珍藏每一幅水彩画、原创绘本、技能勋章与爸爸妈妈写下的温暖里程碑。
            </p>
          </div>
          {body && (body.latest_height_cm !== null || body.latest_weight_kg !== null) && (
            <div className="inline-flex items-center gap-2 rounded-2xl border border-[#388660]/35 bg-[#EDF9F2] px-3.5 py-2 text-xs font-extrabold text-[#225C3E]">
              <Ruler className="h-4 w-4" />
              <span>
                {body.latest_height_cm !== null ? `${body.latest_height_cm} cm` : ""}
                {body.latest_height_cm !== null && body.latest_weight_kg !== null ? " · " : ""}
                {body.latest_weight_kg !== null ? `${body.latest_weight_kg} kg` : ""}
              </span>
            </div>
          )}
        </div>

        {album && (
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="rounded-2xl bg-[#FAF6EE] px-3.5 py-2.5">
              <p className="text-xs font-bold text-[#68594B]">成长里程碑</p>
              <p className="text-lg font-extrabold text-[#2B241E]">{album.milestone_count} 条</p>
            </div>
            <div className="rounded-2xl bg-[#FAF6EE] px-3.5 py-2.5">
              <p className="text-xs font-bold text-[#68594B]">神笔水彩画</p>
              <p className="text-lg font-extrabold text-[#2B241E]">{album.artwork_count} 幅</p>
            </div>
            <div className="rounded-2xl bg-[#FAF6EE] px-3.5 py-2.5">
              <p className="text-xs font-bold text-[#68594B]">故事与晚安书</p>
              <p className="text-lg font-extrabold text-[#2B241E]">{album.storybook_count} 本</p>
            </div>
            <div className="rounded-2xl bg-[#FAF6EE] px-3.5 py-2.5">
              <p className="text-xs font-bold text-[#68594B]">已点亮技能</p>
              <p className="text-lg font-extrabold text-[#2B241E]">{album.mastered_skill_count} 项</p>
            </div>
          </div>
        )}
      </section>

      {composerOpen && (
        <GrowthMilestoneComposer busy={saving} onSubmit={handleCreateMilestone} />
      )}

      {actionError && (
        <div className="rounded-2xl border-2 border-[#D96B43] bg-[#FFF5EE] px-4 py-3 text-sm font-bold text-[#D96B43]">
          {actionError}
        </div>
      )}

      <nav className="no-print flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            aria-pressed={filter === f.id}
            onClick={() => {
              playTapPop();
              setFilter(f.id);
            }}
            className={`rounded-full border-2 px-4 py-1.5 text-xs font-extrabold transition sm:text-sm ${
              filter === f.id
                ? "border-[#2B241E] bg-[#F6D58E] text-[#2B241E]"
                : "border-[#2B241E]/18 bg-[#FFFDF8] text-[#68594B]"
            }`}
          >
            {f.label}
          </button>
        ))}
      </nav>

      {loadError ? (
        <InlineRetryCard message={loadError} onRetry={() => void loadAlbum()} retryLabel="重新翻开成长册" />
      ) : loading ? (
        <p className="py-12 text-center font-bold text-[#68594B]">正在整理宝贝的成长脚印...</p>
      ) : visibleEntries.length === 0 ? (
        <section className="paper-card flex flex-col items-center gap-3 rounded-3xl p-10 text-center">
          <TokenIllustration iconKey="trophy_crown" size={76} />
          <p className="text-base font-extrabold text-[#2B241E]">
            {filter === "artwork" ? "在神笔涂色板保存画作后，就能在这里看到它。"
              : filter === "storybook" ? "在短篇绘本屋创作一本故事书，就能在这里翻阅。"
              : filter === "achievement" ? "获得的勋章和已经实现的心愿会出现在这里。"
              : "点上方「记一个新脚印」，把今天的小发现记下来吧！"}
          </p>
        </section>
      ) : (
        <ol className="relative flex flex-col gap-4 border-l-2 border-dashed border-[#D89216]/45 pl-5">
          {visibleEntries.map((entry) => (
            <li
              key={entry.id}
              className="paper-card relative flex flex-col gap-3 rounded-3xl p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5"
            >
              <span
                aria-hidden="true"
                className="absolute -left-[29px] top-6 h-3.5 w-3.5 rounded-full border-2 border-[#2B241E] bg-[#F6D58E]"
              />
              <div className="flex items-start gap-3.5">
                {entry.image_url ? (
                  <img
                    src={entry.image_url}
                    alt={entry.title_zh}
                    className="h-20 w-20 shrink-0 rounded-2xl border border-[#2B241E]/15 object-cover"
                  />
                ) : (
                  <div className="shrink-0">
                    <TokenIllustration iconKey={entry.icon_key} size={64} />
                  </div>
                )}
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-[#FEF6E0] px-2.5 py-0.5 text-[11px] font-extrabold text-[#7D520A]">
                      {entry.badge_zh}
                    </span>
                    <span className="text-xs font-bold text-[#68594B]">{entry.occurred_date}</span>
                  </div>
                  <h2 className="mt-1 text-base font-extrabold text-[#2B241E] sm:text-lg">
                    {entry.title_zh}
                  </h2>
                  {entry.subtitle_zh && (
                    <p className="mt-0.5 text-xs font-semibold leading-relaxed text-[#68594B] sm:text-sm">
                      {entry.subtitle_zh}
                    </p>
                  )}
                </div>
              </div>

              <div className="no-print flex shrink-0 items-center gap-2 self-end sm:self-center">
                {entry.spoken_text && (
                  <button
                    type="button"
                    aria-label={`朗读${entry.title_zh}`}
                    onClick={() =>
                      void speakText(entry.spoken_text, entry.spoken_lang, {
                        style: entry.spoken_lang === "zh-CN" ? "story_zh" : undefined,
                      })
                    }
                    className="flex h-10 w-10 items-center justify-center rounded-full border border-[#2B241E]/20 bg-[#FAF6EE] text-[#2B241E] hover:bg-[#F6D58E]"
                  >
                    <Volume2 className="h-4 w-4" />
                  </button>
                )}
                {entry.book_id && (
                  <button
                    type="button"
                    onClick={() => onOpenStorybook(entry.book_id!)}
                    className="inline-flex items-center gap-1 rounded-full border border-[#2B241E]/25 bg-[#FFFDF8] px-3 py-1.5 text-xs font-extrabold text-[#2B241E] hover:bg-[#F3EAD8]"
                  >
                    <BookOpen className="h-3.5 w-3.5" /> 打开绘本
                  </button>
                )}
                {entry.milestone_id && (
                  <ConfirmDeleteButton
                    ariaLabel={`删除里程碑${entry.title_zh}`}
                    onConfirmDelete={() => void handleDeleteMilestone(entry.milestone_id!)}
                  />
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
