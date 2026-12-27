import { ArrowLeft, Award, Star, Volume2 } from "lucide-react";
import { type ReactElement, useState } from "react";
import { buildStudioCatalog, type StudioChoice } from "../data/studioCatalog";
import { visibleResume, visibleReviews } from "../services/hubActivities";
import { speakText } from "../speech/speechBridge";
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
import { type CompanionGroupRow, HubCompanionSection } from "../visualizers/HubCompanionSection";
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
  const [showMore, setShowMore] = useState(false);
  const isDirector = child.mode === "director";
  const isToddler = child.age_years <= 4.5;
  const allCards = buildStudioCatalog(child);
  const resumeState = visibleResume(child, resume);
  const reviewQueue = visibleReviews(child, queue);
  const showReview = !isDirector && (!isToddler || showMore) && reviewQueue && reviewQueue.due_total > 0;

  const hiddenSet = new Set<string>(child.hidden_studios ?? []);
  const hasToddlerMore =
    Boolean(reviewQueue && reviewQueue.due_total > 0) ||
    (["math", "english", "spatial_time", "forest_theater", "math_lab", "phonics_lab"] as const).some(
      (id) => !hiddenSet.has(id),
    );
  const featuredCandidates: StudioChoice[] = isDirector
    ? ["math", "english"]
    : isToddler
    ? ["toddler_play", "toddler_english"]
    : ["math_lab", "phonics_lab"];
  const featuredIds = featuredCandidates.filter((id) => !hiddenSet.has(id));

  const rawRows: CompanionGroupRow[] = [];
  if (isDirector) {
    rawRows.push({
      heading: "亲子互动工坊",
      ids: isToddler
        ? ["toddler_play", "toddler_english", "forest_theater"]
        : ["math_lab", "phonics_lab", "spatial_time", "forest_theater"],
    });
  } else if (!isToddler || showMore) {
    rawRows.push({ heading: "分科学习", ids: ["math", "english"] });
    rawRows.push({ heading: "空间与英语对话", ids: ["spatial_time", "forest_theater"] });
    if (isToddler) rawRows.push({ heading: "进阶探索", ids: ["math_lab", "phonics_lab"] });
  }
  rawRows.push({
    heading: "绘本共读、故事窝与涂鸦创作",
    ids: ["storybook", "bedtime_nest", "drawing_book", "vocab_wall"],
  });
  rawRows.push({
    heading: "家庭时光陪伴与小脚印成长册",
    ids: ["family_moments", "growth_album", "weekend_outing"],
  });
  const groupRows = rawRows
    .map((row) => ({ ...row, ids: row.ids.filter((id) => !hiddenSet.has(id)) }))
    .filter((row) => row.ids.length > 0);

  return (
    <div className="mx-auto flex min-h-screen max-w-5xl flex-col gap-4 px-3 pb-10 sm:gap-6 pt-3 sm:px-8 sm:pt-5">
      <header className="relative z-20 md:sticky md:top-2 flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[#2B241E]/12 bg-[#FAF5EB]/90 px-3.5 py-2.5 shadow-[0_6px_20px_-8px_rgba(74,52,30,0.14)] backdrop-blur-md">
        <button
          type="button"
          onClick={() => {
            playTapPop();
            onBackHome();
          }}
          className="tactile-btn inline-flex min-h-11 items-center gap-1.5 rounded-xl border-[#2B241E]/22 bg-[#FFFDF8] px-3.5 py-1.5 text-sm font-extrabold text-[#2B241E] hover:bg-[#F3EAD8]"
        >
          <ArrowLeft className="h-4 w-4" /> 返回门厅
        </button>

        <div className="flex flex-wrap items-center gap-2 [&>button]:min-h-11">
          <button
            type="button"
            onClick={() => {
              playTapPop();
              setStarJarOpen(true);
            }}
            className="tactile-btn inline-flex min-h-11 items-center gap-1.5 rounded-full border-[#D89216]/50 bg-[#FEF6E0] px-3.5 py-1.5 text-xs font-extrabold text-[#7D520A] hover:bg-[#FCE8B2]"
          >
            <Star className="h-4 w-4 fill-[#D89216] text-[#D89216]" />
            星星罐 {starSummary?.available_stars ?? 0}
            {(starSummary?.today_earned ?? 0) > 0 && (
              <span className="text-[#388660]">· 今日 +{starSummary?.today_earned}</span>
            )}
          </button>

          {onOpenStickerAlbum && (
            <button
              type="button"
              onClick={() => {
                playTapPop();
                onOpenStickerAlbum();
              }}
              className="tactile-btn inline-flex min-h-11 items-center gap-1.5 rounded-full border-[#2B241E]/20 bg-[#FFFDF8] px-3.5 py-1.5 text-xs font-extrabold text-[#2B241E] hover:bg-[#F3EAD8]"
            >
              <Award className="h-3.5 w-3.5 text-[#D96B43]" /> 贴纸册
            </button>
          )}

          <ChildModeToggleControl
            isDirector={isDirector}
            switchingMode={switchingMode}
            consoleLockEnabled={consoleLockEnabled}
            onToggleMode={onToggleMode}
          />
        </div>
      </header>

      {errorMsg && (
        <div className="rounded-2xl border-2 border-[#D96B43] bg-[#FFF5EE] px-4 py-3 text-sm font-bold text-[#D96B43]">
          {errorMsg}
        </div>
      )}

      <section className="paper-card flex items-center justify-between gap-4 rounded-3xl px-5 py-4 sm:px-7">
        <div className="flex min-w-0 items-center gap-3 [overflow-wrap:anywhere] max-sm:[&>img]:max-w-14 max-sm:[&>img]:max-h-14">
          <TokenIllustration
            iconKey={isToddler ? "hero_brother_scene" : "hero_sister_scene"}
            size={84}
          />
          <div>
            <h1 className="flex items-center gap-2 text-xl font-extrabold text-[#2B241E] sm:text-3xl">
              <span
                aria-hidden="true"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#FEF6E0] text-xl ring-1 ring-[#2B241E]/12 sm:h-11 sm:w-11 sm:text-2xl"
              >
                {child.avatar_emoji || "🌟"}
              </span>
              <span>{child.display_name}，想玩什么？</span>
            </h1>
            <p className="mt-1 text-xs font-semibold text-[#68594B] sm:text-sm">
              点卡片开始，点喇叭听一听。
            </p>
          </div>
        </div>
        <button
          type="button"
          aria-label="听欢迎语音"
          onClick={() =>
            void speakText(
              `${child.display_name}你好呀！点下面你喜欢的彩色卡片，就可以开始玩啦！`,
              "zh-CN",
              { style: "story_zh" },
            )
          }
          className="tactile-btn flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-[#2B241E] bg-[#F6D58E] text-[#2B241E]"
        >
          <Volume2 className="h-6 w-6" />
        </button>
      </section>

      {resumeState && (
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

      {/* Featured Dual Core Studios */}
      {featuredIds.length > 0 && (
      <section className={`grid grid-cols-1 gap-4 ${featuredIds.length > 1 ? "sm:grid-cols-2" : ""}`}>
        {featuredIds.map((id) => {
          const st = allCards[id];
          const isLastStudio = resumeState?.studio === st.id;
          return (
            <div
              key={st.id}
              className={`paper-card paper-card-hover group relative flex flex-col justify-between rounded-3xl p-5 sm:p-6 ${st.cardBg}`}
            >
              <button
                type="button"
                aria-label={`听一听${st.title}`}
                onClick={(e) => {
                  e.stopPropagation();
                  playTapPop();
                  void speakText(st.voiceLabel, "zh-CN", { style: "story_zh" });
                }}
                className="absolute right-4 top-4 z-10 flex h-10 w-10 items-center justify-center rounded-full border border-[#2B241E]/18 bg-white/90 text-[#2B241E] shadow-2xs transition hover:scale-110 hover:bg-[#F6D58E]"
              >
                <Volume2 className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => {
                  playTapPop();
                  onSelectStudio(st.id);
                }}
                className="flex h-full flex-col items-start justify-between gap-4 text-left"
              >
                <div className="flex w-full items-center gap-4 pr-10">
                  <div className="transition duration-300 group-hover:scale-105">
                    <TokenIllustration iconKey={st.artIcon} size={86} />
                  </div>
                  <div className="flex flex-col items-start gap-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={`rounded-full px-3 py-0.5 text-xs font-extrabold ${st.badgeBg}`}>
                        {st.badge}
                      </span>
                      {isLastStudio && (
                        <span className="rounded-full bg-[#DDF2E5] px-2.5 py-0.5 text-[11px] font-extrabold text-[#225C3E]">
                          上次玩过
                        </span>
                      )}
                    </div>
                    <h2 className="text-2xl font-extrabold text-[#2B241E]">{st.title}</h2>
                  </div>
                </div>

                <p className="text-sm font-semibold leading-relaxed text-[#68594B]">{st.subtitle}</p>

                <span
                  className={`inline-flex items-center rounded-full px-5 py-2 text-sm font-extrabold shadow-xs transition group-hover:scale-103 ${st.ctaColor}`}
                >
                  马上进去玩 →
                </span>
              </button>
            </div>
          );
        })}
      </section>
      )}

      {isToddler && !isDirector && hasToddlerMore && (
        <button type="button" aria-expanded={showMore} onClick={() => { playTapPop(); setShowMore((open) => !open); }}
          className="min-h-12 self-center rounded-full border border-[#68594B]/30 bg-[#FFFDF8] px-6 font-bold text-[#68594B]">
          {showMore ? "收起进阶游戏" : "和大人一起玩进阶游戏"}
        </button>
      )}

      {/* Clean Domain-Grouped Companion Studios */}
      <HubCompanionSection
        rows={groupRows}
        allCards={allCards}
        lastStudio={resumeState?.studio}
        onSelectStudio={onSelectStudio}
      />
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
