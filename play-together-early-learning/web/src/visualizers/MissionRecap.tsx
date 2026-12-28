import { ArrowLeft, Paintbrush, RefreshCw, Sparkles, Square, Star, Volume2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { buildRealWorldTransferTip, getReviewItem, type ReviewItem } from "../services/missionUi";
import { speakSequence, speakText, stopSpeaking } from "../speech/speechBridge";
import type { MissionStep } from "../types/api";
import { TokenIllustration } from "./SvgIcons";

interface Props {
  trackLabel: string;
  steps: MissionStep[];
  earned: number;
  onReplayNew: () => void;
  onOpenDrawingBook?: () => void;
  onExit: () => void;
}

export function MissionRecap({ trackLabel, steps, earned, onReplayNew, onOpenDrawingBook, onExit }: Props) {
  const items = steps.map(getReviewItem).filter((item) => item !== null);
  const transferTip = buildRealWorldTransferTip(steps);
  const [playing, setPlaying] = useState("");
  const [audioError, setAudioError] = useState(false);
  const playback = useRef(0);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
    return () => { playback.current += 1; stopSpeaking(); };
  }, []);

  const listen = async (item: ReviewItem) => {
    const token = ++playback.current;
    stopSpeaking();
    setAudioError(false);
    if (playing === item.id) {
      setPlaying("");
      return;
    }
    setPlaying(item.id);
    const completed = await speakSequence(item.audio).catch(() => false);
    if (token !== playback.current) return;
    setPlaying("");
    setAudioError(!completed && item.audio.length > 0);
  };

  return (
    <main className="mx-auto flex min-h-svh max-w-2xl flex-col justify-center px-3 py-5 sm:px-6">
      <section className="paper-card overflow-hidden rounded-[2rem]">
        <div className="flex items-center gap-3 bg-gradient-to-br from-[#FFF1C9] via-[#FFFAEC] to-[#E7F5E9] p-5 sm:gap-6 sm:p-7">
          <TokenIllustration iconKey="trophy_crown" size={80} />
          <div>
            <p className="text-sm font-bold text-[#68594B]">{trackLabel} · 这一组结束啦</p>
            <h1 ref={heading} tabIndex={-1} className="my-1 text-xl font-extrabold sm:text-2xl">伸个懒腰，休息一下吧！</h1>
            {earned > 0 && (
              <p className="inline-flex items-center gap-1 text-sm font-extrabold text-[#80510A]">
                <Star className="size-4 fill-[#F6C34D]" /> 这次新得 {earned} 颗星
              </p>
            )}
          </div>
        </div>
        {items.length > 0 && (
          <div className="px-4 pt-5 sm:px-7">
            <h2 className="mb-2 text-base font-extrabold">刚才练过的，点一下再听听</h2>
            <ul className="divide-y divide-[#68594B]/15">
              {items.map((item) => {
                const active = playing === item.id;
                return (
                  <li key={item.id}>
                    <button type="button" aria-pressed={active} onClick={() => void listen(item)}
                      className={`flex w-full items-center gap-3 rounded-xl p-2 text-left ${active ? "bg-[#E6F4EC]" : "hover:bg-[#FAF5EB]"}`}>
                      <TokenIllustration iconKey={item.icon} size={44} />
                      <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                        <span className="flex flex-wrap items-center gap-1.5 font-extrabold">
                          {item.title}
                          {item.guided && <span className="rounded-full bg-[#E4F0FB] px-2 py-0.5 text-xs text-[#235783]">一起学的</span>}
                        </span>
                        <span className="mt-0.5 block text-sm leading-relaxed text-[#68594B]">{item.detail}</span>
                      </span>
                      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[#FCE8B2]">
                        {active ? <Square className="size-4 fill-current" /> : <Volume2 className="size-5" />}
                        <span className="sr-only">{active ? "停止" : "再听"}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            {audioError && <p role="status" className="text-sm text-[#903D21]">声音没播完，点一下可以再听。</p>}
          </div>
        )}
        <div className="mx-4 mt-4 flex items-center justify-between gap-3 rounded-2xl border border-[#388660]/30 bg-[#F4FBF7] px-4 py-3 sm:mx-7">
          <div className="min-w-0 flex-1">
            <p className="inline-flex items-center gap-1 text-xs font-extrabold text-[#225C3E]">
              <Sparkles className="size-3.5" /> {transferTip.title}
            </p>
            <p className="mt-1 text-sm font-semibold leading-relaxed text-[#2B241E]">
              {transferTip.promptZh}
            </p>
          </div>
          <button
            type="button"
            aria-label="听生活延伸小挑战"
            onClick={() => void speakText(transferTip.promptZh, "zh-CN")}
            className="grid size-10 shrink-0 place-items-center rounded-full border border-[#388660]/40 bg-white text-[#225C3E] hover:bg-[#E6F4EC]"
          >
            <Volume2 className="size-5" />
          </button>
        </div>
        <div className="grid grid-cols-2 gap-3 p-4 sm:p-7">
          <button type="button" onClick={onExit}
            className="tactile-btn col-span-2 inline-flex min-h-13 items-center justify-center gap-2 rounded-full border-[#225C3E] bg-[#327451] text-lg font-extrabold text-white">
            <ArrowLeft className="size-5" /> 休息一下
          </button>
          {onOpenDrawingBook && (
            <button type="button" onClick={onOpenDrawingBook}
              className="tactile-btn inline-flex min-h-12 items-center justify-center gap-1.5 rounded-full border-[#B17B28] bg-[#FCE8B2] font-bold">
              <Paintbrush className="size-4" /> 去画画
            </button>
          )}
          <button type="button" onClick={onReplayNew}
            className="tactile-btn inline-flex min-h-12 items-center justify-center gap-1.5 rounded-full border-[#68594B]/30 bg-[#FFFDF8] font-bold">
            <RefreshCw className="size-4" /> 再玩一组
          </button>
        </div>
      </section>
    </main>
  );
}
