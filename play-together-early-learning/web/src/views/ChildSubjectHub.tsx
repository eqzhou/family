import { ArrowLeft, RefreshCw, Star, Volume2 } from "lucide-react";
import { type ReactElement, useState } from "react";
import { buildStudioCatalog, type StudioChoice } from "../data/studioCatalog";
import { speakText } from "../speech/speechBridge";
import { playTapPop } from "../speech/soundEffects";
import type {
  AgeInteractionMode,
  ChildProfile,
  ChildStarSummary,
  ResumeCursor,
  ResumeState,
  ReviewQueueSummary,
} from "../types/api";
import { ContinueLearningBanner } from "../visualizers/ContinueLearningBanner";
import { StarJarModal } from "../visualizers/StarJarModal";
import { TokenIllustration } from "../visualizers/SvgIcons";
import { TodayReviewBanner } from "../visualizers/TodayReviewBanner";

export type { StudioChoice };

interface Props {
  child: ChildProfile;
  reviewQueue?: ReviewQueueSummary | null;
  starSummary?: ChildStarSummary | null;
  resumeState?: ResumeState | null;
  switchingMode?: boolean;
  errorMsg?: string;
  onToggleMode: (nextMode: AgeInteractionMode) => void;
  onSelectStudio: (choice: StudioChoice) => void;
  onResumeStudio?: (choice: StudioChoice, cursor: ResumeCursor) => void;
  onBackHome: () => void;
}

export function ChildSubjectHub({
  child,
  reviewQueue = null,
  starSummary = null,
  resumeState = null,
  switchingMode = false,
  errorMsg = "",
  onToggleMode,
  onSelectStudio,
  onResumeStudio,
  onBackHome,
}: Props): ReactElement {
  const [starJarOpen, setStarJarOpen] = useState(false);
  const [showMore, setShowMore] = useState(false);
  const [confirmMode, setConfirmMode] = useState(false);
  const isDirector = child.mode === "director";
  const isToddler = child.age_years <= 4.5;
  const allCards = buildStudioCatalog(child);
  const showReview = !isDirector && (!isToddler || showMore) && reviewQueue && reviewQueue.due_total > 0;

  const featuredIds: [StudioChoice, StudioChoice] = isDirector
    ? ["math", "english"]
    : isToddler
    ? ["toddler_play", "toddler_english"]
    : ["math_lab", "phonics_lab"];

  const groupRows: Array<{ heading: string; ids: StudioChoice[] }> = [];
  if (isDirector) {
    groupRows.push({
      heading: "亲子互动工坊",
      ids: isToddler
        ? ["toddler_play", "toddler_english", "forest_theater"]
        : ["math_lab", "phonics_lab", "spatial_time", "forest_theater"],
    });
  } else if (!isToddler || showMore) {
    groupRows.push({ heading: "分科学习", ids: ["math", "english"] });
    groupRows.push({ heading: "空间与英语对话", ids: ["spatial_time", "forest_theater"] });
    if (isToddler) groupRows.push({ heading: "进阶探索", ids: ["math_lab", "phonics_lab"] });
  }
  groupRows.push({
    heading: "绘本共读、故事窝与涂鸦创作",
    ids: ["storybook", "bedtime_nest", "drawing_book", "vocab_wall"],
  });

  return (
    <div className="mx-auto flex min-h-screen max-w-5xl flex-col gap-6 px-4 pb-10 pt-3 sm:px-8 sm:pt-5">
      <header className="sticky top-2 z-20 flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[#2B241E]/12 bg-[#FAF5EB]/90 px-3.5 py-2.5 shadow-[0_6px_20px_-8px_rgba(74,52,30,0.14)] backdrop-blur-md">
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

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              playTapPop();
              setStarJarOpen(true);
            }}
            className="tactile-btn inline-flex items-center gap-1.5 rounded-full border-[#D89216]/50 bg-[#FEF6E0] px-3.5 py-1.5 text-xs font-extrabold text-[#7D520A] hover:bg-[#FCE8B2]"
          >
            <Star className="h-4 w-4 fill-[#D89216] text-[#D89216]" />
            星星罐 {starSummary?.available_stars ?? 0}
            {(starSummary?.today_earned ?? 0) > 0 && (
              <span className="text-[#388660]">· 今日 +{starSummary?.today_earned}</span>
            )}
          </button>

          <button
            type="button"
            aria-expanded={confirmMode}
            disabled={switchingMode}
            onClick={() => {
              playTapPop();
              setConfirmMode((open) => !open);
            }}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#2B241E]/18 bg-[#FFFDF8] px-3.5 py-1.5 text-xs font-extrabold text-[#68594B] transition hover:bg-[#F3EAD8] disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${switchingMode ? "animate-spin" : ""}`} />
            {isDirector ? "陪玩模式" : "点玩模式"} · 家长切换
          </button>
        </div>
      </header>

      {confirmMode && (
        <section className="paper-card flex flex-wrap items-center gap-3 rounded-2xl p-4">
          <p className="flex-1 basis-56 text-sm font-semibold">
            {isDirector ? "切换后，孩子可以自己点图答题。" : "切换后，由大人拿着游戏卡陪孩子玩。"}
            数学和英语会换成对应模式的活动。
          </p>
          <button type="button" className="min-h-11 px-3 font-bold" onClick={() => setConfirmMode(false)}>保持原样</button>
          <button type="button" className="min-h-11 rounded-full bg-[#327451] px-5 font-bold text-white"
            onClick={() => {
              setConfirmMode(false);
              onToggleMode(isDirector ? "explorer" : "director");
            }}>确认切换</button>
        </section>
      )}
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
            <h1 className="text-xl font-extrabold text-[#2B241E] sm:text-3xl">
              {child.display_name}想先玩哪一个呀？
            </h1>
            <p className="mt-1 text-xs font-semibold text-[#68594B] sm:text-sm">
              点卡片开始，点喇叭听玩法。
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

      {(resumeState && allCards[resumeState.studio]) || showReview ? (
        <div
          className={`grid grid-cols-1 gap-4 ${
            resumeState && allCards[resumeState.studio] && showReview
              ? "lg:grid-cols-2"
              : ""
          }`}
        >
          {resumeState && allCards[resumeState.studio] && (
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

          {showReview && (
            <TodayReviewBanner
              childName={child.display_name}
              reviewQueue={reviewQueue}
              onStartReviewTrack={onSelectStudio}
            />
          )}
        </div>
      ) : null}

      {/* Featured Dual Core Studios */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2">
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

      {isToddler && !isDirector && (
        <button type="button" aria-expanded={showMore} onClick={() => setShowMore((open) => !open)}
          className="min-h-12 self-center rounded-full border border-[#68594B]/30 bg-[#FFFDF8] px-6 font-bold text-[#68594B]">
          {showMore ? "收起进阶游戏" : "和大人一起玩进阶游戏"}
        </button>
      )}

      {/* Clean Domain-Grouped Companion Studios */}
      <div className="flex flex-col gap-5">
        {groupRows.map((row) => (
          <section key={row.heading} className="flex flex-col gap-2.5">
            <h2 className="px-1 text-sm font-extrabold text-[#68594B]">{row.heading}</h2>
            <div
              className={`grid grid-cols-1 gap-3.5 ${
                row.ids.length === 4 ? "sm:grid-cols-2" : row.ids.length >= 3 ? "sm:grid-cols-3" : "sm:grid-cols-2"
              }`}
            >
              {row.ids.map((id) => {
                const st = allCards[id];
                const isLastStudio = resumeState?.studio === st.id;
                return (
                  <div
                    key={st.id}
                    className={`paper-card paper-card-hover group relative rounded-3xl p-4 ${st.cardBg}`}
                  >
                    <button
                      type="button"
                      aria-label={`听一听${st.title}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        playTapPop();
                        void speakText(st.voiceLabel, "zh-CN", { style: "story_zh" });
                      }}
                      className="absolute right-3 top-3 z-10 flex h-11 w-11 items-center justify-center rounded-full border border-[#2B241E]/15 bg-white/90 text-[#68594B] transition hover:bg-[#F6D58E] hover:text-[#2B241E]"
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        playTapPop();
                        onSelectStudio(st.id);
                      }}
                      className="flex w-full items-center gap-3.5 pr-11 text-left"
                    >
                      <TokenIllustration iconKey={st.artIcon} size={62} />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-lg font-extrabold text-[#2B241E]">{st.title}</span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${st.badgeBg}`}
                          >
                            {st.badge}
                          </span>
                          {isLastStudio && (
                            <span className="rounded-full bg-[#DDF2E5] px-2 py-0.5 text-[10px] font-extrabold text-[#225C3E]">
                              上次
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 line-clamp-2 text-xs font-semibold text-[#68594B]">
                          {st.subtitle}
                        </p>
                      </div>
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </div>
      {starJarOpen && (
        <StarJarModal
          child={child}
          initialSummary={starSummary}
          onClose={() => setStarJarOpen(false)}
        />
      )}
    </div>
  );
}
