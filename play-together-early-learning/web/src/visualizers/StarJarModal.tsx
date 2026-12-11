import { Gift, Sparkles, Star, Volume2, X } from "lucide-react";
import { type ReactElement, useEffect, useState } from "react";
import { apiClient } from "../services/apiClient";
import { computeWishProgress } from "../services/resumeUi";
import { speakText, stopSpeaking } from "../speech/speechBridge";
import { playTapPop } from "../speech/soundEffects";
import type { ChildProfile, ChildStarSummary, StarEvent, StarWish } from "../types/api";
import { TokenIllustration } from "./SvgIcons";

interface Props {
  child: ChildProfile;
  initialSummary: ChildStarSummary | null;
  onClose: () => void;
}

function StarJarGraphic({ fillPct }: { fillPct: number }): ReactElement {
  const clamped = Math.max(8, Math.min(100, fillPct));
  const liquidHeight = Math.round((clamped / 100) * 64);
  const liquidY = 92 - liquidHeight;
  return (
    <svg
      width="78"
      height="102"
      viewBox="0 0 78 102"
      fill="none"
      aria-hidden="true"
      className="shrink-0 drop-shadow-[0_6px_12px_rgba(216,146,22,0.22)]"
    >
      <defs>
        <clipPath id="jar-interior">
          <rect x="13" y="26" width="52" height="66" rx="16" />
        </clipPath>
      </defs>
      <rect x="24" y="6" width="30" height="12" rx="4" fill="#D5A36A" stroke="#2B241E" strokeWidth="2.4" />
      <rect x="20" y="17" width="38" height="7" rx="3.5" fill="#F3EAD8" stroke="#2B241E" strokeWidth="2.4" />
      <rect x="11" y="24" width="56" height="70" rx="18" fill="#FFFDF8" stroke="#2B241E" strokeWidth="2.6" />
      <g clipPath="url(#jar-interior)">
        <rect x="11" y={liquidY} width="56" height={liquidHeight + 6} fill="#FCE39E" />
        <path
          d={`M11 ${liquidY} Q25 ${liquidY - 5} 39 ${liquidY} T67 ${liquidY} L67 96 L11 96 Z`}
          fill="#F6C453"
          opacity="0.72"
        />
        <path d="M29 66l2.4 4.8 5.3.8-3.8 3.7.9 5.3-4.8-2.5-4.8 2.5.9-5.3-3.8-3.7 5.3-.8L29 66z" fill="#D89216" />
        <path d="M49 54l1.9 3.8 4.2.6-3 3 .7 4.2-3.8-2-3.8 2 .7-4.2-3-3 4.2-.6L49 54z" fill="#D96B43" />
        <circle cx="43" cy="79" r="3" fill="#FFFDF8" opacity="0.85" />
      </g>
      <path d="M20 34v44" stroke="#FFFFFF" strokeWidth="3.5" strokeLinecap="round" opacity="0.8" />
    </svg>
  );
}

export function StarJarModal({ child, initialSummary, onClose }: Props): ReactElement {
  const [summary, setSummary] = useState<ChildStarSummary | null>(initialSummary);
  const [wishes, setWishes] = useState<StarWish[]>(
    initialSummary?.next_wish ? [initialSummary.next_wish] : [],
  );
  const [events, setEvents] = useState<StarEvent[]>(initialSummary?.recent_events ?? []);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        stopSpeaking();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      stopSpeaking();
    };
  }, [onClose]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setErrorMsg("");
    void apiClient
      .getChildStars(child.id, 15)
      .then((res) => {
        if (cancelled) return;
        setSummary(res.summary);
        setWishes(res.wishes);
        setEvents(res.events);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setErrorMsg(err instanceof Error ? err.message : "星星罐加载失败，请稍后重试");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [child.id]);

  const avail = summary?.available_stars ?? 0;
  const total = summary?.total_earned ?? 0;
  const today = summary?.today_earned ?? 0;
  const stage = summary?.jar_stage;
  const stagePct = stage
    ? Math.min(100, Math.round((stage.current_in_stage / Math.max(1, stage.stage_target)) * 100))
    : 0;

  const handleSpeakJar = () => {
    playTapPop();
    const nextWish = summary?.next_wish;
    const wishNote = nextWish
      ? avail >= nextWish.cost_stars
        ? `已经攒够星星啦，快找爸爸妈妈兑现${nextWish.title_zh}吧！`
        : `再集${nextWish.cost_stars - avail}颗小星星，就能解锁${nextWish.title_zh}哦！`
      : "继续开心地探索工坊吧！";
    void speakText(
      `${child.display_name}的星星罐里现在有${avail}颗亮晶晶的小星星，今天收获了${today}颗！${wishNote}`,
      "zh-CN",
      { style: "story_zh" },
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${child.display_name}的星星罐`}
      className="animate-backdrop-in fixed inset-0 z-50 flex items-center justify-center bg-[#2B241E]/45 p-4 backdrop-blur-xs"
      onClick={() => {
        stopSpeaking();
        onClose();
      }}
    >
      <div
        className="paper-card animate-modal-in max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] p-5 sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-[#2B241E]/10 pb-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#FEF6E0] text-[#D89216]">
              <Star className="h-6 w-6 fill-[#D89216]" />
            </span>
            <div>
              <h2 className="text-xl font-extrabold text-[#2B241E]">
                {child.display_name}的魔法星星罐
              </h2>
              <p className="text-xs font-semibold text-[#68594B]">
                {stage ? `当前等级：${stage.title_zh}` : "每一步认真探索都会点亮星星"}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="播报星星罐"
              onClick={handleSpeakJar}
              className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-[#2B241E] bg-[#F6D58E] text-[#2B241E] hover:bg-[#F2C86B]"
            >
              <Volume2 className="h-5 w-5" />
            </button>
            <button
              type="button"
              aria-label="关闭星星罐"
              onClick={() => {
                playTapPop();
                stopSpeaking();
                onClose();
              }}
              className="flex h-10 w-10 items-center justify-center rounded-full border border-[#2B241E]/20 bg-[#FAF6EE] text-[#2B241E] hover:bg-[#F3EAD8]"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {errorMsg && (
          <div className="mt-4 rounded-2xl border border-[#D96B43] bg-[#FFF5EE] px-4 py-2.5 text-sm font-bold text-[#D96B43]">
            {errorMsg}
          </div>
        )}

        <section className="mt-4 rounded-3xl border-2 border-[#D89216]/35 bg-gradient-to-br from-[#FEF6E0] via-[#FFFDF8] to-[#FFF4E0] p-5">
          <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center sm:gap-6">
            <StarJarGraphic fillPct={stagePct} />
            <div className="w-full flex-1 text-center sm:text-left">
              <div className="flex flex-wrap items-baseline justify-center gap-2 sm:justify-start">
                <span className="text-4xl font-extrabold tracking-tight text-[#B56E08]">
                  {avail}
                </span>
                <span className="text-sm font-extrabold text-[#7D520A]">颗可用小星星</span>
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-center gap-2 text-xs font-extrabold sm:justify-start">
                <span className="rounded-full bg-[#EBF7F0] px-3 py-1 text-[#225C3E]">
                  今日收获 +{today}
                </span>
                <span className="rounded-full bg-white/90 px-3 py-1 text-[#43372C] ring-1 ring-[#2B241E]/10">
                  历史累计 {total} ⭐
                </span>
              </div>
              {stage && (
                <div className="mt-3.5">
                  <div className="flex items-center justify-between text-xs font-extrabold text-[#7D520A]">
                    <span className="inline-flex items-center gap-1">
                      <Sparkles className="h-3.5 w-3.5" /> {stage.title_zh}
                    </span>
                    <span>
                      {total} / {stage.next_milestone} ⭐
                    </span>
                  </div>
                  <div className="mt-1.5 h-3 overflow-hidden rounded-full bg-white/95 ring-1 ring-[#D89216]/25">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#F6C453] to-[#D96B43] transition-all duration-300"
                      style={{ width: `${stagePct}%` }}
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>

        <section className="mt-5">
          <div className="mb-2.5 flex items-center justify-between">
            <h3 className="inline-flex items-center gap-1.5 text-sm font-extrabold text-[#2B241E]">
              <Gift className="h-4 w-4 text-[#D96B43]" /> 家庭心愿清单
            </h3>
            <span className="text-[11px] font-bold text-[#68594B]">
              攒够星星后请爸爸妈妈在档案台兑现哦
            </span>
          </div>

          {loading && wishes.length === 0 ? (
            <p className="py-4 text-center text-sm font-bold text-[#68594B]">正在打开心愿单...</p>
          ) : wishes.length === 0 ? (
            <p className="rounded-2xl bg-[#FAF6EE] p-4 text-center text-sm font-semibold text-[#68594B]">
              爸爸妈妈还没有设置家庭心愿，快去「学习档案与打印台」添加吧！
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {wishes.map((wish) => {
                const prog = computeWishProgress(avail, wish.cost_stars);
                return (
                  <div
                    key={wish.id}
                    className={`rounded-2xl border-2 p-3.5 ${
                      prog.ready
                        ? "border-[#388660] bg-[#EDF9F2]"
                        : "border-[#2B241E]/12 bg-[#FAF6EE]/80"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <TokenIllustration iconKey={wish.icon_key} size={46} />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-extrabold text-[#2B241E]">
                          {wish.title_zh}
                        </div>
                        <div className="mt-0.5 text-xs font-bold text-[#7D520A]">
                          需要 {wish.cost_stars} ⭐
                          {wish.redeemed_count > 0 && (
                            <span className="ml-1.5 text-[#388660]">
                              · 已兑现 {wish.redeemed_count} 次
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-white">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          prog.ready ? "bg-[#388660]" : "bg-[#D89216]"
                        }`}
                        style={{ width: `${prog.pct}%` }}
                      />
                    </div>
                    <p className="mt-1.5 text-[11px] font-extrabold text-[#5C4E41]">
                      {prog.ready
                        ? "已攒够！可以找爸爸妈妈兑现啦 ✨"
                        : `还差 ${prog.remaining} 颗星就达成啦`}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {events.length > 0 && (
          <section className="mt-5">
            <h3 className="mb-2 text-sm font-extrabold text-[#2B241E]">最近星星足迹</h3>
            <ul className="space-y-1.5">
              {events.slice(0, 8).map((ev) => (
                <li
                  key={ev.id}
                  className="flex items-center justify-between gap-3 rounded-xl bg-[#FAF6EE] px-3.5 py-2 text-xs font-bold"
                >
                  <span className="truncate text-[#2B241E]">{ev.reason_zh}</span>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 font-extrabold ${
                      ev.delta > 0
                        ? "bg-[#FEF6E0] text-[#7D520A]"
                        : "bg-[#EBF7F0] text-[#225C3E]"
                    }`}
                  >
                    {ev.delta > 0 ? `+${ev.delta} ⭐` : `兑现 ${Math.abs(ev.delta)} ⭐`}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
