import { ArrowLeft, Award, Star } from "lucide-react";
import { type ReactElement, useCallback, useEffect, useState } from "react";
import { buildStudioCatalog, type StudioChoice } from "../data/studioCatalog";
import { visibleResume, visibleReviews } from "../services/hubActivities";
import { stopSpeaking } from "../speech/speechBridge";
import { hubTopics, studioTopic, TOPICS, type TopicFilter } from "../services/hubTopics";
import { HubTopicPicker } from "../visualizers/HubTopicPicker";
import { ReadAloudButton } from "../visualizers/ReadAloudButton";
import { playTapPop } from "../speech/soundEffects";
import type {
  AgeInteractionMode,
  ChildProfile,
  ChildStarSummary,
  ResumeCursor,
  ResumeState,
  ReviewQueueSummary,
  StarJarSkinId,
} from "../types/api";
import { ChildModeToggleControl } from "../visualizers/ChildModeToggleButton";
import { ContinueLearningBanner } from "../visualizers/ContinueLearningBanner";
import { DailyAdventureCard } from "../visualizers/DailyAdventureCard";
import { HubStudioCard, HubCompanionSection } from "../visualizers/HubCompanionSection";
import { StarJarModal } from "../visualizers/StarJarModal";
import { TokenIllustration } from "../visualizers/SvgIcons";
import { TodayReviewBanner } from "../visualizers/TodayReviewBanner";

export type { StudioChoice };

interface Props {
  child: ChildProfile;
  reviewQueue?: ReviewQueueSummary | null;
  starSummary?: ChildStarSummary | null;
  jarSkin?: StarJarSkinId;
  consoleLockEnabled?: boolean;
  resumeState?: ResumeState | null;
  switchingMode?: boolean;
  errorMsg?: string;
  onToggleMode: (nextMode: AgeInteractionMode, parentPin?: string) => void;
  onSelectStudio: (choice: StudioChoice) => void;
  onResumeStudio?: (choice: StudioChoice, cursor: ResumeCursor) => void;
  onOpenStickerAlbum?: () => void;
  onStarsUpdated?: () => void;
  onBackHome: () => void;
}

export function ChildSubjectHub({
  child,
  reviewQueue: queue,
  starSummary = null,
  jarSkin = "honey",
  consoleLockEnabled = false,
  resumeState: resume,
  switchingMode = false,
  errorMsg = "",
  onToggleMode,
  onSelectStudio,
  onResumeStudio,
  onOpenStickerAlbum,
  onStarsUpdated,
  onBackHome,
}: Props): ReactElement {
  const [starJarOpen, setStarJarOpen] = useState(false);
  const isDirector = child.mode === "director";
  const isToddler = child.age_years <= 4.5;
  const allCards = buildStudioCatalog(child);
  const [{ topic, showMore }, setFilter] = useState<{ topic: TopicFilter; showMore: boolean }>(() => {
    const entry = window.history.state;
    if (entry?.familyRoute?.kind !== "hub" || entry.familyRoute.childId !== child.id) {
      return { topic: "all", showMore: false };
    }
    return {
      topic: TOPICS.find(item => item.id === entry.hubTopic)?.id ?? "all",
      showMore: entry.hubExpanded === true && !isDirector && isToddler,
    };
  });
  const { selected, topics, hasAdvanced, featuredIds, groupRows, empty } = hubTopics(child, topic, showMore);
  const all = selected === "all";
  const resumeState = visibleResume(child, resume);
  const reviewQueue = visibleReviews(child, queue);
  const showReview = all && !isDirector && (!isToddler || showMore) && reviewQueue && reviewQueue.due_total > 0;
  const canExpand = hasAdvanced || (all && isToddler && !isDirector && Boolean(reviewQueue));

  const selectTopic = useCallback((next: TopicFilter, expanded = showMore) => {
    stopSpeaking();
    setFilter({ topic: next, showMore: expanded });
    // Keep a filter only on this visit, without adding a browser Back step.
    const entry = window.history.state;
    if (entry?.familyRoute?.kind !== "hub" || entry.familyRoute.childId !== child.id) return;
    try {
      window.history.replaceState({ ...entry, hubTopic: next, hubExpanded: expanded }, "");
    } catch (error) {
      console.warn("无法保留工坊分类，本次仍可切换", error);
    }
  }, [child.id, showMore]);

  // A successful profile change can invalidate the history entry as well as the open cards.
  useEffect(() => {
    const expanded = showMore && isToddler && !isDirector;
    if (selected !== topic || expanded !== showMore) selectTopic(selected, expanded);
  }, [isDirector, isToddler, selected, topic, showMore, selectTopic]);

  return (
    <div className="mx-auto flex min-h-screen max-w-5xl flex-col gap-4 px-3 pb-10 sm:gap-6 pt-3 sm:px-8 sm:pt-5">
      <header className="flex flex-wrap items-center justify-between gap-1 sm:gap-3">
        <button type="button" aria-label="返回门厅" onClick={() => { playTapPop(); onBackHome(); }}
          className="inline-flex min-h-11 items-center gap-1 rounded-full border border-[#D9CFBC] bg-[#FFFDF8] px-3 text-sm font-bold hover:bg-[#F3EAD8]">
          <ArrowLeft aria-hidden className="size-4" /> 门厅
        </button>
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-3">
          <button type="button" onClick={() => { stopSpeaking(); playTapPop(); setStarJarOpen(true); }}
            className="inline-flex min-h-11 items-center gap-1 rounded-full border border-[#E9C57B] bg-[#FFF3CD] px-2.5 text-sm font-extrabold text-[#74490A] hover:bg-[#FCE8B2]">
            <Star aria-hidden className="size-4 fill-[#F2B536] text-[#AB680D]" />
            星星罐 {starSummary?.available_stars ?? "—"}
            {!!starSummary?.today_earned && <span className="hidden text-[#286144] sm:inline">· 今日 +{starSummary.today_earned}</span>}
          </button>
          {onOpenStickerAlbum && (
            <button type="button" onClick={() => { playTapPop(); onOpenStickerAlbum(); }}
              className="inline-flex min-h-11 items-center gap-1 rounded-full border border-[#D9CFBC] bg-[#FFFDF8] px-2.5 text-sm font-bold hover:bg-[#F3EAD8]">
              <Award aria-hidden className="size-4 text-[#B74D29]" /> 贴纸册
            </button>
          )}
        </div>
      </header>

      {errorMsg && <div role="alert" className="rounded-2xl bg-[#FFF5EE] p-4 font-bold text-[#9C441F]">{errorMsg}</div>}

      <section className={`flex flex-wrap items-center gap-2 rounded-[1.75rem] bg-gradient-to-br p-3 sm:gap-4 sm:px-6 ${isToddler
        ? "from-[#D6EDDB] to-[#FFF4D5]" : "from-[#FFE2BD] to-[#FFF5E6]"}`}>
        <span className="shrink-0 max-sm:[&>img]:size-16!">
          <TokenIllustration iconKey={isToddler ? "hero_brother_scene" : "hero_sister_scene"} size={92} />
        </span>
        <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
          <h1 className="text-xl font-extrabold leading-tight sm:text-3xl">
            <span aria-hidden className="mr-1 text-lg">{child.avatar_emoji || "🌟"}</span>
            {child.display_name}的{isToddler ? "乐园" : "工坊"}
          </h1>
          <p className="mt-1 text-sm font-semibold text-[#68594B]">
            {empty ? "今天可以和家人一起玩。" : "点卡片玩，点喇叭听。"}
          </p>
        </div>
        <ReadAloudButton label="听欢迎语音" prompt={empty
          ? `${child.display_name}，今天和家人一起玩吧。`
          : `${child.display_name}，你好呀！点喜欢的卡片开始玩，点小喇叭听介绍。`} />
        <div className="flex basis-full flex-wrap items-center justify-between gap-1.5 md:basis-auto md:justify-end">
          {!!starSummary?.today_earned && <span className="pl-2 text-xs font-bold text-[#286144] sm:hidden">今天收集了 {starSummary.today_earned} 颗星</span>}
          <ChildModeToggleControl isDirector={isDirector} switchingMode={switchingMode}
            consoleLockEnabled={consoleLockEnabled} onToggleMode={onToggleMode} />
        </div>
      </section>

      <HubTopicPicker topics={topics} selected={selected} onSelect={selectTopic} />

      {resumeState && (all || studioTopic[resumeState.studio] === selected) && (
        <ContinueLearningBanner
          childName={child.display_name}
          resume={resumeState}
          studioCard={allCards[resumeState.studio]}
          onResume={(studio, cursor) => {
            if (onResumeStudio) onResumeStudio(studio, cursor);
            else onSelectStudio(studio);
          }}
        />
      )}

      <div className={all ? "contents" : "hidden"}>
        <DailyAdventureCard
          childId={child.id}
          hiddenStudios={child.hidden_studios}
          childName={child.display_name}
          onOpenStep={(studio, cursor) => {
            if (cursor && onResumeStudio) onResumeStudio(studio, cursor);
            else onSelectStudio(studio);
          }}
          onGrandSlamAwarded={onStarsUpdated}
        />
      </div>

      {showReview && (
        <TodayReviewBanner
          childName={child.display_name}
          reviewQueue={reviewQueue}
          onStartReviewTrack={(studio, cursor) => {
            if (cursor && onResumeStudio) onResumeStudio(studio, cursor);
            else onSelectStudio(studio);
          }}
        />
      )}

      {featuredIds.length > 0 && (
        <section aria-label="推荐活动" className={`grid gap-3 ${featuredIds.length > 1 ? "md:grid-cols-2" : ""}`}>
          {featuredIds.map(id => (
            <HubStudioCard key={id} card={allCards[id]} featured last={resumeState?.studio === id} onSelect={onSelectStudio} />
          ))}
        </section>
      )}

      {canExpand && (
        <button type="button" aria-expanded={showMore} onClick={() => { playTapPop(); selectTopic(selected, !showMore); }}
          className="min-h-12 self-center rounded-full border border-[#68594B]/30 bg-[#FFFDF8] px-6 font-bold text-[#68594B]">
          {showMore ? "收起进阶游戏" : "和大人一起玩进阶游戏"}
        </button>
      )}

      <HubCompanionSection rows={groupRows} allCards={allCards}
        lastStudio={resumeState?.studio} onSelectStudio={onSelectStudio} />
      {empty && !resumeState && (
        <p className="paper-card rounded-3xl p-5 text-center font-semibold text-[#68594B]">
          暂时没有开放的活动。家长可以在学习档案里选择要显示的活动。
        </p>
      )}
      {starJarOpen && (
        <StarJarModal
          child={child}
          initialSummary={starSummary}
          jarSkin={jarSkin}
          onOpenStickerAlbum={onOpenStickerAlbum}
          onClose={() => setStarJarOpen(false)}
        />
      )}
    </div>
  );
}
