import {
  BookOpenCheck,
  Clock3,
  Compass,
  Gift,
  LogOut,
  MoonStar,
  Play,
  Sparkles,
  Star,
  SunMedium,
  Volume2,
} from "lucide-react";
import { type ReactElement } from "react";
import type { StudioChoice } from "../data/studioCatalog";
import { computeWishProgress, formatRelativeResumeTime } from "../services/resumeUi";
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

        <section className="paper-card flex flex-col-reverse items-center justify-between gap-5 rounded-3xl px-6 py-6 sm:flex-row sm:px-9 sm:py-7">
          <div className="text-center sm:text-left">
            <h1 className="text-3xl font-extrabold tracking-tight text-[#2B241E] sm:text-4xl">
              一起玩 · 家庭启蒙绘本工坊
            </h1>
            <p className="mt-2.5 max-w-xl text-sm leading-relaxed font-semibold text-[#68594B] sm:text-base">
              科学数感与空间时钟 · 自然拼读与森林情景对话 · 宝宝双语磨耳朵 · AI 水彩绘本画室
            </p>
          </div>
          <div className="animate-float-slow shrink-0">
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
          const resumeState = boot?.resume_states?.[child.id] ?? null;
          const nextWish = starSummary?.next_wish ?? null;
          const wishProg =
            starSummary && nextWish
              ? computeWishProgress(starSummary.available_stars, nextWish.cost_stars)
              : null;
          return (
            <div
              key={child.id}
              className={`paper-card paper-card-hover group flex flex-col items-start justify-between gap-4 rounded-3xl p-6 text-left sm:p-7 ${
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
                  <div className="transition duration-300 group-hover:scale-105">
                    <TokenIllustration iconKey={sceneIcon} size={112} />
                  </div>
                  <div className="flex flex-col items-end gap-1.5">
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
                      <span className="inline-flex items-center gap-1 rounded-full border border-[#D89216]/35 bg-[#FEF6E0] px-3 py-1 text-xs font-extrabold text-[#7D520A]">
                        <Star className="h-3.5 w-3.5 fill-[#D89216] text-[#D89216]" />
                        {starSummary.available_stars} 颗星
                        {starSummary.today_earned > 0 && (
                          <span className="text-[#225C3E]">· 今日 +{starSummary.today_earned}</span>
                        )}
                      </span>
                    )}
                    {nextWish && wishProg && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-white/85 px-2.5 py-0.5 text-[11px] font-bold text-[#5C4E41] ring-1 ring-[#2B241E]/10">
                        <Gift className="h-3 w-3 text-[#D96B43]" />
                        {wishProg.ready
                          ? `「${nextWish.title_zh}」可兑现`
                          : `距「${nextWish.title_zh}」差 ${wishProg.remaining}⭐`}
                      </span>
                    )}
                  </div>
                </div>

                <div>
                  <h2 className="text-2xl font-extrabold text-[#2B241E]">
                    {child.display_name}（{child.age_years} 岁）
                  </h2>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#68594B]">
                    {isToddler
                      ? `宝宝数学角 · 零字母英语磨耳朵 · 数学/英语各 18 张客厅实景卡（${child.math_stage} / ${child.english_stage}）`
                      : `数感空间 ${child.math_stage} · 26 字母自然拼读 · 高频词造句 · AI 森林对话（${child.english_stage}）`}
                  </p>
                </div>
              </button>

              {resumeState && (
                <button
                  type="button"
                  onClick={() => onResumeChildStudio(child, resumeState.studio, resumeState.cursor)}
                  className="flex w-full items-center justify-between gap-2 rounded-2xl border border-[#388660]/30 bg-[#EDF9F2]/90 px-3.5 py-2.5 text-left transition hover:bg-[#DDF2E5]"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-[#225C3E]">
                      <Clock3 className="h-3.5 w-3.5 shrink-0" />
                      <span>继续上次学习 · {formatRelativeResumeTime(resumeState.updated_at)}</span>
                    </div>
                    <p className="mt-0.5 truncate text-xs font-bold text-[#2B241E]">
                      {resumeState.title_zh}
                      {resumeState.subtitle_zh ? ` · ${resumeState.subtitle_zh}` : ""}
                    </p>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#388660] px-3 py-1 text-xs font-extrabold text-white">
                    <Play className="h-3 w-3 fill-white" /> 继续
                  </span>
                </button>
              )}

              <div className="flex w-full items-center justify-between border-t border-[#2B241E]/8 pt-4">
                <button
                  type="button"
                  onClick={() => onSelectChild(child)}
                  className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-extrabold text-white shadow-xs transition hover:scale-103 ${
                    isToddler ? "bg-[#388660]" : "bg-[#D96B43]"
                  }`}
                >
                  {isToddler ? (
                    <>
                      <Volume2 className="h-4 w-4" />
                      进入{child.display_name}乐园 →
                    </>
                  ) : (
                    <>
                      <Compass className="h-4 w-4" />
                      进入{child.display_name}工坊 →
                    </>
                  )}
                </button>
                <Sparkles className="h-5 w-5 text-[#D89216] transition group-hover:rotate-12" />
              </div>
            </div>
          );
        })}
          </main>
        </>
      )}

      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-[#2B241E]/10 pt-4 text-xs font-semibold text-[#68594B]">
        <span>数学英语分开专注 · 绘本与 AI 绘画本随时自由畅玩 · 不限时无锁屏</span>
        <span>
          {boot?.budget?.ai_live
            ? "OpenAI 四槽位智能体与生图引擎在线"
            : "本地确定性引擎就绪"}
        </span>
      </footer>
    </div>
  );
}
