import {
  BookOpenCheck,
  Compass,
  Gift,
  LogOut,
  MoonStar,
  Sparkles,
  Star,
  SunMedium,
  Users,
} from "lucide-react";
import { type ReactElement } from "react";
import { buildStudioCatalog, type StudioChoice } from "../data/studioCatalog";
import { visibleResume } from "../services/hubActivities";
import { ContinueLearningBanner } from "../visualizers/ContinueLearningBanner";
import { computeWishProgress } from "../services/resumeUi";
import type { BootstrapDTO, ChildProfile, PublicUser, ResumeCursor } from "../types/api";
import { AddChildCard } from "../visualizers/AddChildCard";
import { InlineRetryCard } from "../visualizers/InlineRetryCard";
import { TokenIllustration } from "../visualizers/SvgIcons";

interface Props {
  boot: BootstrapDTO | null;
  errorMsg: string;
  onRetry: () => void;
  onOpenParent: () => void;
  onSelectChild: (child: ChildProfile) => void;
  onResumeChildStudio: (child: ChildProfile, studio: StudioChoice, cursor: ResumeCursor) => void;
  onOpenCoPlay?: () => void;
  onOpenWeekendOuting?: () => void;
  user: PublicUser | null;
  logoutPending?: boolean;
  onLogout: () => void;
  onChildCreated: (child: ChildProfile) => void;
}

export function HomeLandingView({
  boot,
  errorMsg,
  onRetry,
  onOpenParent,
  onSelectChild,
  onResumeChildStudio,
  onOpenCoPlay,
  onOpenWeekendOuting,
  user,
  logoutPending = false,
  onLogout,
  onChildCreated,
}: Props): ReactElement {
  const hourNow = new Date().getHours();
  const isLateNight = hourNow < 5 || hourNow >= 21;
  const timeGreeting =
    hourNow < 5
      ? "夜深了 · 轻柔晚安故事时光"
      : hourNow < 11
        ? "早安 · 晨间轻松启蒙时光"
        : hourNow < 18
          ? "下午好 · 一起探索数感与英语"
          : "晚上好 · 温馨亲子绘本时光";

  return (
    <div className="mx-auto flex min-h-screen max-w-5xl flex-col justify-between px-5 py-7 sm:px-8 sm:py-10">
      <header className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-extrabold ${
              isLateNight ? "bg-[#EBE5F8] text-[#4C368A]" : "bg-[#FEF6E0] text-[#7D520A]"
            }`}
          >
            {isLateNight ? (
              <MoonStar className="h-4 w-4 text-[#5A429D]" />
            ) : (
              <SunMedium className="h-4 w-4 text-[#D89216]" />
            )}
            {timeGreeting}
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {user && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F3EAD8] px-3.5 py-1 text-xs font-extrabold text-[#2B241E]">
                <Sparkles className="h-4 w-4" /> 当前账号：{user.display_name}
              </span>
            )}
            <button
              type="button"
              onClick={onOpenParent}
              className="tactile-btn inline-flex items-center gap-2 rounded-2xl border-[#2B241E]/22 bg-[#FFFDF8] px-4 py-2 text-sm font-extrabold text-[#2B241E] hover:bg-[#F3EAD8]"
            >
              <BookOpenCheck className="h-4 w-4 text-[#388660]" /> 学习档案与打印台
            </button>
            {user && (
              <button
                type="button"
                disabled={logoutPending}
                onClick={onLogout}
                className="inline-flex items-center gap-1.5 rounded-2xl border border-[#D96B43]/40 bg-[#FFF5EE] px-4 py-2 text-sm font-extrabold text-[#D96B43] hover:bg-[#FFEDE4] disabled:opacity-60"
              >
                <LogOut className="h-4 w-4" /> {logoutPending ? "正在退出..." : "退出登录"}
              </button>
            )}
          </div>
        </div>

        <section className="paper-card flex items-center justify-between gap-2 rounded-3xl px-4 py-4 sm:gap-5 sm:px-9 sm:py-7">
          <div className="min-w-0 text-left">
            <h1 className="text-2xl font-extrabold tracking-tight text-[#2B241E] sm:text-4xl">
              一起玩
            </h1>
            <p className="mt-2.5 max-w-xl text-sm leading-relaxed font-semibold text-[#68594B] sm:text-base">
              选自己的小天地，数一数、听英语，或一起读故事。
            </p>
          </div>
          <div className="animate-float-slow shrink-0 max-sm:[&>img]:max-w-24 max-sm:[&>img]:max-h-24">
            <TokenIllustration iconKey="hero_family_banner" size={146} />
          </div>
        </section>
      </header>

      {errorMsg && !boot ? (
        <div className="my-7">
          <InlineRetryCard message={errorMsg} onRetry={onRetry} retryLabel="重新连接工坊" />
        </div>
      ) : (
        <>
          {errorMsg && (
            <div className="my-5 rounded-2xl border-2 border-[#D96B43] bg-[#FFF5EE] p-4 font-bold text-[#D96B43]">
              {errorMsg}
            </div>
          )}

          {boot && boot.children.length === 0 && (
            <div className="my-6">
              <AddChildCard
                title="添加第一个宝贝档案"
                description="还没有宝贝档案，填写昵称与年龄后将自动进入专属学习空间。"
                submitLabel="创建第一个宝贝档案"
                onCreated={onChildCreated}
              />
            </div>
          )}

          <main className="my-7 grid grid-cols-1 gap-6 sm:grid-cols-2">
        {(boot?.children ?? []).map((child) => {
          const isToddler = child.age_years <= 4.5;
          const sceneIcon = isToddler ? "hero_brother_scene" : "hero_sister_scene";
          const starSummary = boot?.star_summaries?.[child.id] ?? null;
          const resumeState = visibleResume(child, boot?.resume_states?.[child.id]);
          const resumeCard = resumeState && buildStudioCatalog(child)[resumeState.studio];
          const nextWish = starSummary?.next_wish ?? null;
          const wishProg =
            starSummary && nextWish
              ? computeWishProgress(starSummary.available_stars, nextWish.cost_stars)
              : null;
          return (
            <div
              key={child.id}
              className={`paper-card paper-card-hover group flex min-w-0 flex-col items-start justify-between gap-4 rounded-3xl p-4 text-left sm:p-6 ${
                isToddler
                  ? "bg-gradient-to-br from-[#F4FBF6] to-[#FFFDF8] hover:border-[#388660]/45"
                  : "bg-gradient-to-br from-[#FFFBF1] to-[#FFFDF8] hover:border-[#D96B43]/45"
              }`}
            >
              <button
                type="button"
                onClick={() => onSelectChild(child)}
                className="flex w-full flex-col items-start gap-4 text-left"
              >
                <div className="flex w-full items-start justify-between gap-3">
                  <div className="shrink-0 transition duration-300 group-hover:scale-105 max-md:[&>img]:max-w-20 max-md:[&>img]:max-h-20">
                    <TokenIllustration iconKey={sceneIcon} size={112} />
                  </div>
                  <div className="flex min-w-0 flex-col items-end gap-1.5 [overflow-wrap:anywhere]">
                    <span
                      className={`rounded-full px-3.5 py-1 text-xs font-extrabold ${
                        isToddler
                          ? "bg-[#DDF2E5] text-[#225C3E]"
                          : "bg-[#FCE8B2] text-[#7D520A]"
                      }`}
                    >
                      {child.mode === "director" ? "家长实景陪玩" : "自主探索"}
                    </span>
                    {starSummary && (
                      <span className="inline-flex flex-wrap items-center justify-end gap-1 rounded-2xl border border-[#D89216]/35 bg-[#FEF6E0] px-3 py-1 text-xs font-extrabold text-[#7D520A]">
                        <Star className="h-3.5 w-3.5 fill-[#D89216] text-[#D89216]" />
                        {starSummary.available_stars} 颗星
                        {starSummary.today_earned > 0 && (
                          <span className="text-[#225C3E]">· 今日 +{starSummary.today_earned}</span>
                        )}
                      </span>
                    )}
                    {nextWish && wishProg && (
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 ${
                          wishProg.ready || nextWish.ready_to_redeem
                            ? "bg-[#EDF9F2] text-[#225C3E] ring-[#388660]/30"
                            : "bg-white/85 text-[#5C4E41] ring-[#2B241E]/10"
                        }`}
                      >
                        <Gift className={`h-3 w-3 ${wishProg.ready || nextWish.ready_to_redeem ? "text-[#388660]" : "text-[#D96B43]"}`} />
                        {wishProg.ready || nextWish.ready_to_redeem
                          ? `✨ 已攒够可兑现！「${nextWish.title_zh}」`
                          : `距「${nextWish.title_zh}」差 ${wishProg.remaining}⭐`}
                      </span>
                    )}
                  </div>
                </div>

                <div>
                  <h2 className="flex items-center gap-2 text-2xl font-extrabold text-[#2B241E] [overflow-wrap:anywhere]">
                    <span
                      aria-hidden="true"
                      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/90 text-xl ring-1 ring-[#2B241E]/12"
                    >
                      {child.avatar_emoji || "🌟"}
                    </span>
                    <span>
                      {child.display_name}（{child.age_years} 岁）
                    </span>
                  </h2>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#68594B]">
                    {child.mode === "director" ? "大人拿着游戏卡，一起玩数学、听英语。"
                      : isToddler ? "喂小恐龙，听音找图，拍拍手唱歌。"
                      : "玩数学、听英语，也可以画自己的故事。"}
                  </p>
                </div>
              </button>

              {resumeState && resumeCard && (
                <ContinueLearningBanner
                  compact childName={child.display_name} resume={resumeState} studioCard={resumeCard}
                  onResume={(studio, cursor) => onResumeChildStudio(child, studio, cursor)}
                />
              )}

              <div className="flex w-full items-center justify-between border-t border-[#2B241E]/8 pt-4">
                <button
                  type="button"
                  onClick={() => onSelectChild(child)}
                  className={`inline-flex min-h-12 min-w-0 items-center gap-2 rounded-full px-4 py-2 text-sm font-extrabold text-white shadow-xs transition [overflow-wrap:anywhere] hover:scale-103 ${
                    isToddler ? "bg-[#327451]" : "bg-[#B74D29]"
                  }`}
                >
                  <Compass className="size-5 shrink-0" />
                  进入{child.display_name}{isToddler ? "乐园" : "工坊"} →
                </button>
                <Sparkles className="h-5 w-5 text-[#D89216] transition group-hover:rotate-12" />
              </div>
            </div>
          );
        })}
          </main>
          {boot && boot.children.length >= 2 && onOpenCoPlay && (
            <section className="paper-card paper-card-hover mb-6 flex flex-wrap items-center justify-between gap-4 rounded-3xl border-2 border-[#D89216]/35 bg-gradient-to-r from-[#FFF9EA] via-[#FFFDF8] to-[#EDF9F2] px-5 py-4 sm:px-7">
              <div className="min-w-0 flex-1">
                <h2 className="inline-flex items-center gap-2 text-lg font-extrabold text-[#2B241E]">
                  <Users className="h-5 w-5 text-[#388660]" /> 姐弟一起玩双人桌
                </h2>
                <p className="mt-1 text-xs font-semibold text-[#68594B] sm:text-sm">
                  小老师考考你一起赢星星，还能合力攒满全家大心愿！
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenCoPlay}
                className="tactile-btn inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border-[#225C3E] bg-[#388660] px-5 py-2 text-sm font-extrabold text-white"
              >
                打开双人桌 →
              </button>
            </section>
          )}
          {boot && boot.children.length > 0 && onOpenWeekendOuting && (
            <section className="paper-card paper-card-hover mb-6 flex flex-wrap items-center justify-between gap-4 rounded-3xl border-2 border-[#388660]/30 bg-gradient-to-r from-[#EDF9F2] via-[#FFFDF8] to-[#FEF6E0] px-5 py-4 sm:px-7">
              <div className="min-w-0 flex-1">
                <h2 className="inline-flex items-center gap-2 text-lg font-extrabold text-[#2B241E]">
                  <Compass className="h-5 w-5 text-[#388660]" /> 周末亲子 · 出游副驾驶
                </h2>
                <p className="mt-1 text-xs font-semibold text-[#68594B] sm:text-sm">
                  晴雨双方案、零屏寻宝 BINGO 打印，复盘同步成长册、户外打卡与晚安故事。
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenWeekendOuting}
                className="tactile-btn inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border-[#225C3E] bg-[#388660] px-5 py-2 text-sm font-extrabold text-white"
              >
                规划周末出游 →
              </button>
            </section>
          )}
        </>
      )}

      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-[#2B241E]/10 pt-4 text-xs font-semibold text-[#68594B]">
        <span>家长可在学习档案里调整玩法和每日时长。</span>
        <span>
          {boot?.budget?.ai_live
            ? "AI 创作已连接"
            : "本地练习可用"}
        </span>
      </footer>
    </div>
  );
}
