import { ArrowRight, Gift, Square, Star, Volume2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { buildStudioCatalog, type StudioChoice } from "../data/studioCatalog";
import { visibleResume } from "../services/hubActivities";
import { computeWishProgress, describeResume } from "../services/resumeUi";
import { getSpeechEpoch, speakText, stopSpeaking } from "../speech/speechBridge";
import type { ChildProfile, ChildStarSummary, ResumeCursor, ResumeState } from "../types/api";
import { ContinueLearningBanner } from "./ContinueLearningBanner";
import { TokenIllustration } from "./SvgIcons";

interface Props {
  child: ChildProfile;
  summary?: ChildStarSummary;
  resume?: ResumeState | null;
  onEnter: () => void;
  onResume: (studio: StudioChoice, cursor: ResumeCursor) => void;
}

function NameReader({ name, prompt }: { name: string; prompt: string }) {
  const active = useRef<number | null>(null);
  const [reading, setReading] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const stop = () => {
      if (active.current === getSpeechEpoch()) stopSpeaking();
      active.current = null;
    };
    const onVisibility = () => {
      if (document.hidden) {
        stop();
        setReading(false);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      stop();
    };
  }, []);

  async function toggle() {
    if (active.current === getSpeechEpoch()) {
      stopSpeaking();
      active.current = null;
      setReading(false);
      return;
    }
    setFailed(false);
    setReading(true);
    const speech = speakText(prompt, "zh-CN", { style: "story_zh" });
    const epoch = getSpeechEpoch();
    active.current = epoch;
    const completed = await speech.catch(() => false);
    if (active.current !== epoch) return;
    active.current = null;
    setReading(false);
    setFailed(!completed && epoch === getSpeechEpoch());
  }

  return (
    <button type="button" aria-label={reading ? "停止朗读" : failed ? `点我重试，听听${name}的介绍` : `听听${name}的介绍`}
      onClick={() => void toggle()}
      className="flex shrink-0 flex-col items-center gap-1 rounded-2xl">
      <span className="grid size-12 place-items-center rounded-full border border-black/10 bg-white/90 text-[#504438] shadow-sm active:bg-[#FCE8B2]">
        {reading ? <Square className="size-4 fill-current" /> : <Volume2 className="size-6" />}
      </span>
      {failed && <span role="status" className="text-xs font-bold text-[#68594B]">点我重试</span>}
    </button>
  );
}

function StarsAndWish({ summary }: { summary: ChildStarSummary }) {
  const wish = summary.next_wish;
  const progress = wish && computeWishProgress(summary.available_stars, wish.cost_stars);
  const ready = progress?.ready || wish?.ready_to_redeem;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-1 text-sm font-bold text-[#68594B]">
      <span className="inline-flex items-center gap-1">
        <Star aria-hidden className="size-4 fill-[#FFD86F] text-[#B76F06]" />
        <span className="text-[#754A08]">{summary.available_stars} 颗星</span>
        {summary.today_earned > 0 && <span className="text-xs text-[#286144]">· 今天 +{summary.today_earned}</span>}
      </span>
      {wish && progress && (
        <div className="min-w-0 max-w-sm flex-[1_1_11rem]">
          <div className="flex items-center gap-1.5 text-xs">
            <Gift aria-hidden className="size-4 shrink-0 text-[#AC4D2E]" />
            <span className="min-w-0 [overflow-wrap:anywhere]">{wish.title_zh}</span>
            <span className="ml-auto shrink-0 text-[#286144]">{ready ? "可以兑现啦" : `还差 ${progress.remaining} 颗`}</span>
          </div>
          <div aria-hidden className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-black/8">
            <div className="h-full rounded-full bg-[#468562]" style={{ width: ready ? "100%" : `${Math.min(99, progress.pct)}%` }} />
          </div>
        </div>
      )}
    </div>
  );
}

export function HomeChildCard({ child, summary, resume, onEnter, onResume }: Props) {
  const toddler = child.age_years <= 4.5;
  const space = toddler ? "乐园" : "工坊";
  const name = child.display_name;
  const saved = visibleResume(child, resume);
  const studio = saved && buildStudioCatalog(child)[saved.studio];
  const last = saved && studio && describeResume(saved, studio.title);
  const prompt = `这是${name}的${space}。点小${toddler ? "恐龙" : "兔子"}就能进去啦。`
    + (last ? `也可以点下面的绿色按钮，${last.action}。` : "");

  return (
    <article aria-label={`${name}的${space}`}
      className={`paper-card flex min-w-0 flex-col gap-3 rounded-[1.75rem] bg-gradient-to-br p-3.5 sm:gap-4 sm:p-5 ${toddler
        ? "from-[#DDF2E4] via-[#F4FCF5] to-[#FFFDF8] border-[#B2D3BD]"
        : "from-[#FFE7CD] via-[#FFF7E9] to-[#FFFDF8] border-[#EBC7A6]"}`}>
      <div className="flex flex-1 items-start gap-2">
        <button type="button" onClick={onEnter} aria-label={`进入${name}${space} →`}
          className="group flex min-w-0 flex-1 items-center gap-2 self-stretch rounded-2xl text-left sm:gap-4">
          <span className="shrink-0 motion-safe:transition-transform motion-safe:group-hover:scale-105 [&>img]:size-[clamp(4.5rem,23vw,7rem)]!">
            <TokenIllustration iconKey={toddler ? "hero_brother_scene" : "hero_sister_scene"} size={112} />
          </span>
          <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
            <span className="block text-[1.4rem] font-extrabold leading-tight sm:text-2xl">
              <span aria-hidden className="mr-1 text-lg">{child.avatar_emoji || "🌟"}</span>{name}
            </span>
            <span className="mt-1 block text-xs font-bold text-[#68594B]">
              {child.age_years} 岁 · {child.mode === "director" ? "亲子陪玩" : "自主探索"}
            </span>
            <span className={`mt-2.5 inline-flex min-h-11 items-center justify-center gap-1 rounded-full px-3 text-sm font-extrabold text-white shadow-sm sm:px-5 ${toddler
              ? "bg-[#286A4C] group-hover:bg-[#20573E]" : "bg-[#AF4829] group-hover:bg-[#923C22]"}`}>
              进入{space}<ArrowRight aria-hidden className="size-4 shrink-0" />
            </span>
          </span>
        </button>
        <NameReader name={name} prompt={prompt} />
      </div>
      {saved && studio && (
        <ContinueLearningBanner compact childName={name} resume={saved} studioCard={studio} onResume={onResume} />
      )}
      {summary && <div className="mt-auto border-t border-black/8 pt-3"><StarsAndWish summary={summary} /></div>}
    </article>
  );
}
