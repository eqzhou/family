import { BookOpenCheck, Compass, LogOut, Plus, Sparkles, SunMedium, Volume2 } from "lucide-react";
import { type ReactElement, useState } from "react";
import type { BootstrapDTO, ChildProfile, PublicUser } from "../types/api";
import { apiClient } from "../services/apiClient";
import { InlineRetryCard } from "../visualizers/InlineRetryCard";
import { TokenIllustration } from "../visualizers/SvgIcons";

interface Props {
  boot: BootstrapDTO | null;
  errorMsg: string;
  onRetry: () => void;
  onOpenParent: () => void;
  onSelectChild: (child: ChildProfile) => void;
  user: PublicUser | null;
  onLogout: () => void;
  onChildCreated: (child: ChildProfile) => void;
}

export function HomeLandingView({
  boot,
  errorMsg,
  onRetry,
  onOpenParent,
  onSelectChild,
  user,
  onLogout,
  onChildCreated,
}: Props): ReactElement {
  const hourNow = new Date().getHours();
  const timeGreeting =
    hourNow < 11
      ? "早安 · 晨间轻松启蒙时光"
      : hourNow < 18
        ? "下午好 · 一起探索数感与英语"
        : "晚上好 · 温馨亲子绘本时光";
  const [createError, setCreateError] = useState("");

  const handleCreateFirstChild = async () => {
    try {
      const child = await apiClient.createChild({
        display_name: "朵朵",
        age_years: 4.0,
        mode: "explorer",
        avatar_emoji: "🌟",
        interests: [],
        math_stage: "M0",
        english_stage: "E0",
        daily_limit_seconds: 900,
      });
      onChildCreated(child);
    } catch (err: unknown) {
      setCreateError(err instanceof Error ? err.message : "创建第一个宝贝档案失败");
    }
  };

  return (
    <div className="mx-auto flex min-h-screen max-w-5xl flex-col justify-between px-5 py-7 sm:px-8 sm:py-10">
      <header className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FEF6E0] px-3.5 py-1 text-xs font-extrabold text-[#7D520A]">
            <SunMedium className="h-4 w-4 text-[#D89216]" />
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
                onClick={onLogout}
                className="inline-flex items-center gap-1.5 rounded-2xl border border-[#D96B43]/40 bg-[#FFF5EE] px-4 py-2 text-sm font-extrabold text-[#D96B43] hover:bg-[#FFEDE4]"
              >
                <LogOut className="h-4 w-4" /> 退出登录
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
            <section className="paper-card flex flex-col items-center gap-4 rounded-3xl px-6 py-8">
              <div className="text-center">
                <h2 className="text-2xl font-extrabold text-[#2B241E]">添加第一个宝贝档案</h2>
                <p className="mt-2 text-sm leading-relaxed text-[#68594B]">
                  还没有宝贝档案。创建第一个宝贝档案后，将自动进入其学习空间。
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleCreateFirstChild()}
                className="tactile-btn inline-flex items-center gap-2 rounded-2xl border-[#225C3E] bg-[#388660] px-6 py-3 text-base font-extrabold text-white hover:bg-[#317855]"
              >
                <Plus className="h-5 w-5" /> 创建第一个宝贝档案
              </button>
              {createError && (
                <p className="text-sm font-bold text-[#D96B43]">{createError}</p>
              )}
            </section>
          )}

          <main className="my-7 grid grid-cols-1 gap-6 sm:grid-cols-2">
        {(boot?.children ?? []).map((child) => {
          const isToddler = child.age_years <= 4.5;
          const sceneIcon = isToddler ? "hero_brother_scene" : "hero_sister_scene";
          return (
            <button
              key={child.id}
              type="button"
              onClick={() => onSelectChild(child)}
              className={`paper-card group flex flex-col items-start justify-between gap-5 rounded-3xl p-6 text-left transition duration-200 hover:-translate-y-1.5 sm:p-7 ${
                isToddler
                  ? "bg-gradient-to-br from-[#F4FBF6] to-[#FFFDF8] hover:border-[#388660]/45"
                  : "bg-gradient-to-br from-[#FFFBF1] to-[#FFFDF8] hover:border-[#D96B43]/45"
              }`}
            >
              <div className="flex w-full items-center justify-between gap-3">
                <div className="transition duration-300 group-hover:scale-105">
                  <TokenIllustration iconKey={sceneIcon} size={118} />
                </div>
                <span
                  className={`self-start rounded-full px-3.5 py-1 text-xs font-extrabold ${
                    isToddler
                      ? "bg-[#DDF2E5] text-[#225C3E]"
                      : "bg-[#FCE8B2] text-[#7D520A]"
                  }`}
                >
                  {child.mode === "director" ? "家长实景陪玩" : "自主探索"}
                </span>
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

              <div className="flex w-full items-center justify-between border-t border-[#2B241E]/8 pt-4">
                <span
                  className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-extrabold text-white shadow-xs transition group-hover:scale-103 ${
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
                </span>
                <Sparkles className="h-5 w-5 text-[#D89216] transition group-hover:rotate-12" />
              </div>
            </button>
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
