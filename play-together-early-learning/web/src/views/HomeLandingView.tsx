import { ArrowUpRight, BookOpenCheck, Compass, LogOut, MoonStar, SunMedium, Users } from "lucide-react";
import { type ReactElement, useEffect, useRef, useState } from "react";
import type { StudioChoice } from "../data/studioCatalog";
import { formatLocalDateKey } from "../services/resumeUi";
import { stopSpeaking } from "../speech/speechBridge";
import { HomeChildCard } from "../visualizers/HomeChildCard";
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
  const logoutDialog = useRef<HTMLDialogElement>(null);
  const [now, setNow] = useState(() => new Date());
  const hour = now.getHours();
  const night = hour < 5 || hour >= 21;
  const greeting = night ? "夜深了" : hour < 11 ? "早上好" : hour < 14 ? "中午好" : hour < 18 ? "下午好" : "晚上好";
  const children = boot?.children ?? [];
  const canPlayTogether = boot && boot.children.length >= 2 && Boolean(onOpenCoPlay);
  const canPlanOuting = children.length > 0 && Boolean(onOpenWeekendOuting);

  useEffect(() => {
    let hiddenAt: number | null = document.hidden ? Date.now() : null;
    let dateKey = formatLocalDateKey();
    const onVisibility = () => {
      if (document.hidden) {
        hiddenAt ??= Date.now();
        return;
      }
      const current = new Date();
      const today = formatLocalDateKey(current);
      setNow(current);
      if (today !== dateKey || (hiddenAt !== null && Date.now() - hiddenAt >= 60_000)) onRetry();
      dateKey = today;
      hiddenAt = null;
    };
    document.addEventListener("visibilitychange", onVisibility);
    const timer = window.setInterval(onVisibility, 60_000);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [onRetry]);

  return (
    <div className="mx-auto flex min-h-dvh max-w-5xl flex-col gap-4 px-3 py-3 sm:gap-6 sm:px-8 sm:py-6">
      <header className="flex items-center justify-between gap-2 px-1">
        <h1 className="flex items-center gap-2 text-xl font-black tracking-tight sm:text-2xl">
          <span className="grid size-9 place-items-center rounded-[14px] bg-[#316D50] text-[#FFF6D7] shadow-sm">
            <BookOpenCheck aria-hidden className="size-5" />
          </span>
          一起玩
        </h1>
        <button type="button" onClick={onOpenParent}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-[#D9CFBC] bg-[#FFFDF8] px-3 text-sm font-bold text-[#554937] hover:bg-[#F3EAD8] sm:px-5">
          学习档案与打印台 <ArrowUpRight aria-hidden className="size-4" />
        </button>
      </header>

      <main className="flex flex-col gap-4 sm:gap-6">
        <section className={`relative isolate flex min-h-32 items-center justify-between overflow-hidden rounded-[1.75rem] px-4 sm:min-h-48 sm:px-9 ${night
          ? "bg-gradient-to-br from-[#333452] to-[#5A5484] text-[#FFF9E5]"
          : "bg-gradient-to-br from-[#E3F0E7] via-[#EEF5DF] to-[#FFE8B1] text-[#224B38]"}`}>
          <svg aria-hidden viewBox="0 0 800 85" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 -z-10 h-1/3 w-full">
            <path d="M0 57Q125 82 264 55T555 42T800 14V85H0Z" fill={night ? "#aaa3d5" : "#9AC998"} opacity=".32" />
            <path d="M0 72Q220 43 380 70T650 50T800 36V85H0Z" fill={night ? "#232642" : "#67AC82"} opacity=".24" />
          </svg>
          <div className="min-w-0 py-4 sm:py-7">
            <p className="flex items-center gap-1.5 text-sm font-bold">
              {hour < 5 || hour >= 18 ? <MoonStar aria-hidden className="size-5" /> : <SunMedium aria-hidden className="size-5 text-[#A46009]" />}
              {greeting}
            </p>
            <h2 className="mt-1 text-[clamp(1.35rem,6vw,2.25rem)] font-black leading-tight tracking-tight">
              {!children.length ? "欢迎来一起玩" : night ? "晚安，小伙伴" : "今天谁来玩？"}
            </h2>
            <p className="mt-2 text-sm font-semibold leading-relaxed sm:text-base">
              {!children.length ? "先给孩子建个小档案吧。" : night ? "困了就安心休息吧。" : "点头像，或按喇叭听一听。"}
            </p>
          </div>
          <div className="shrink-0 [&>img]:size-[clamp(6.5rem,29vw,11rem)]!">
            <TokenIllustration iconKey={night ? "sleep" : "hero_family_banner"} size={176} />
          </div>
        </section>

        {errorMsg && (
          <div role="alert">
            <InlineRetryCard message={errorMsg} onRetry={onRetry} retryLabel="重新连接工坊" />
          </div>
        )}

        {boot && children.length === 0 && (
          <AddChildCard title="添加第一个宝贝档案" description="填写昵称和年龄，就能进入孩子自己的学习空间。"
            submitLabel="创建第一个宝贝档案" onCreated={onChildCreated} />
        )}

        {children.length > 0 && (
          <section aria-label="选择孩子" className={`grid gap-4 sm:gap-5 ${children.length > 1 ? "md:grid-cols-2" : ""}`}>
            {children.map(child => (
              <HomeChildCard key={child.id} child={child}
                summary={boot?.star_summaries?.[child.id]} resume={boot?.resume_states?.[child.id]}
                onEnter={() => onSelectChild(child)}
                onResume={(studio, cursor) => onResumeChildStudio(child, studio, cursor)} />
            ))}
          </section>
        )}

        {(canPlayTogether || canPlanOuting) && (
          <section aria-label="全家一起玩" className={`grid gap-3 ${canPlayTogether && canPlanOuting ? "sm:grid-cols-2" : ""}`}>
            {canPlayTogether && (
              <button type="button" onClick={onOpenCoPlay}
                className="paper-card flex items-center gap-3 rounded-3xl p-4 text-left hover:border-[#CB983D]">
                <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-[#FCE8B2] text-[#83520A]"><Users aria-hidden /></span>
                <span className="flex-1">
                  <span className="block font-extrabold">双人桌</span>
                  <span className="block text-sm text-[#68594B]">轮流当小老师，一起猜一猜</span>
                </span>
                <ArrowUpRight aria-hidden className="size-5 text-[#68594B]" />
              </button>
            )}
            {canPlanOuting && (
              <button type="button" onClick={onOpenWeekendOuting}
                className="paper-card flex items-center gap-3 rounded-3xl p-4 text-left hover:border-[#599570]">
                <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-[#DDF2E5] text-[#286144]"><Compass aria-hidden /></span>
                <span className="flex-1">
                  <span className="block font-extrabold">周末亲子出游</span>
                  <span className="block text-sm text-[#68594B]">选个好去处，带上寻宝卡</span>
                </span>
                <ArrowUpRight aria-hidden className="size-5 text-[#68594B]" />
              </button>
            )}
          </section>
        )}
      </main>

      <footer className="mt-auto flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-black/10 px-1 pt-2 text-xs font-semibold text-[#68594B]">
        <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
          {user && <p className="text-sm font-bold">{user.display_name}</p>}
          <p>{boot?.budget?.ai_live ? "AI 创作已连接" : "本地练习可用"}</p>
        </div>
        {user && (
          <>
            <button type="button" disabled={logoutPending} aria-haspopup="dialog"
              onClick={() => { stopSpeaking(); logoutDialog.current?.showModal(); }}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm hover:bg-[#F3EAD8]">
              <LogOut aria-hidden className="size-4" /> {logoutPending ? "正在退出…" : "退出登录"}
            </button>
            <dialog ref={logoutDialog} aria-labelledby="logout-title" aria-describedby="logout-hint"
              className="paper-card m-auto w-[min(90vw,24rem)] rounded-3xl p-6 text-center text-[#2B241E] backdrop:bg-[#2B241E]/40">
              <h2 id="logout-title" className="text-xl font-extrabold">要退出登录吗？</h2>
              <p id="logout-hint" className="my-4 text-sm leading-relaxed text-[#68594B] [overflow-wrap:anywhere]">
                退出「{user.display_name}」后，下次打开需要重新登录。
              </p>
              <div className="grid grid-cols-2 gap-3 text-base">
                <button type="button" onClick={() => logoutDialog.current?.close()}
                  className="tactile-btn min-h-12 rounded-full border-[#225C3E] bg-[#327451] px-2 text-white">继续玩</button>
                <button type="button" disabled={logoutPending} onClick={() => { logoutDialog.current?.close(); onLogout(); }}
                  className="min-h-12 rounded-full border border-[#D3B7A6] px-2 text-[#A03E24]">确认退出</button>
              </div>
            </dialog>
          </>
        )}
      </footer>
    </div>
  );
}
