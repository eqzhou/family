import { type ReactElement, useState } from "react";
import { useChildStars } from "../services/useChildStars";
import { useStudioResumeTab } from "../services/useStudioResumeTab";
import { playTapPop } from "../speech/soundEffects";
import type { ChildProfile, ChildStarSummary, ResumeCursor } from "../types/api";
import { WorkshopShell, type WorkshopTabDef } from "../visualizers/WorkshopShell";
import { ToddlerFeedDinoLab } from "../visualizers/toddler/ToddlerFeedDinoLab";
import { ToddlerShapeHomeLab } from "../visualizers/toddler/ToddlerShapeHomeLab";
import { ToddlerSizeOrderLab } from "../visualizers/toddler/ToddlerSizeOrderLab";
import { ToddlerSortLab } from "../visualizers/toddler/ToddlerSortLab";

export type ToddlerTier = "2yo" | "3.5yo";
type ToddlerTab = "feed" | "sort" | "size" | "shape";
const VALID_TABS: readonly ToddlerTab[] = ["feed", "sort", "size", "shape"];

interface Props {
  child: ChildProfile;
  initialCursor?: ResumeCursor;
  starSummary?: ChildStarSummary | null;
  onBack: () => void;
}

const TABS: Array<WorkshopTabDef<ToddlerTab>> = [
  { id: "feed", title: "喂动物", desc: "按数取物与公平分", artIcon: "dino" },
  { id: "sort", title: "分篮子", desc: "8+ 主题与三篮分类", artIcon: "apple" },
  { id: "size", title: "比一比", desc: "大小长短高矮轻重", artIcon: "bear" },
  { id: "shape", title: "找图形", desc: "7 图形与 6 方位", artIcon: "star" },
];

export function ToddlerPlaygroundView({
  child,
  initialCursor,
  starSummary,
  onBack,
}: Props): ReactElement {
  const [tier, setTier] = useState<ToddlerTier>(() => (child.age_years < 3.0 ? "2yo" : "3.5yo"));
  const [activeTab, setActiveTab] = useStudioResumeTab<ToddlerTab>({
    childId: child.id,
    studio: "toddler_play",
    titleZh: "宝宝数学角",
    validTabs: VALID_TABS,
    defaultTab: "feed",
    initialCursor,
    formatSubtitle: (tab) => {
      const meta = TABS.find((t) => t.id === tab);
      return meta ? `正在玩：${meta.title}` : "";
    },
  });
  const starState = useChildStars(child.id, starSummary);

  const earnStar = () => {
    const tabMeta = TABS.find((t) => t.id === activeTab);
    starState.recordClientStar("toddler_play", `宝宝数学角·${tabMeta?.title ?? "启蒙"}`);
  };

  return (
    <WorkshopShell
      workshopTitle={`${child.display_name} · 宝宝数学启蒙角`}
      starLabel="宝宝星星"
      stars={starState.sessionStars}
      totalStars={starState.availableStars}
      cappedNote={starState.cappedNote}
      burstKey={starState.burstKey}
      tabs={TABS}
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      onBack={onBack}
    >
      <div className="mb-4 flex flex-wrap items-center justify-center gap-2">
        {([
          ["2yo", "🌱 2岁启蒙档"],
          ["3.5yo", "🚀 3.5岁进阶档"],
        ] as const).map(([key, label]) => (
          <button
            key={key}
            type="button"
            aria-pressed={tier === key}
            onClick={() => {
              playTapPop();
              setTier(key);
            }}
            className={`min-h-10 rounded-full border-2 border-[#2B241E] px-4 py-1 text-xs font-extrabold transition sm:text-sm ${
              tier === key ? "bg-[#F6D58E] text-[#2B241E]" : "bg-[#FFFDF8] text-[#68594B]"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {activeTab === "feed" && (
        <ToddlerFeedDinoLab childId={child.id} tier={tier} onStarEarned={earnStar} />
      )}
      {activeTab === "sort" && (
        <ToddlerSortLab childId={child.id} tier={tier} onStarEarned={earnStar} />
      )}
      {activeTab === "size" && (
        <ToddlerSizeOrderLab childId={child.id} tier={tier} onStarEarned={earnStar} />
      )}
      {activeTab === "shape" && (
        <ToddlerShapeHomeLab childId={child.id} tier={tier} onStarEarned={earnStar} />
      )}
    </WorkshopShell>
  );
}
