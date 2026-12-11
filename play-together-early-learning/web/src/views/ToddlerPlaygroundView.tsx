import type { ReactElement } from "react";
import { useChildStars } from "../services/useChildStars";
import { useStudioResumeTab } from "../services/useStudioResumeTab";
import type { ChildProfile, ChildStarSummary, ResumeCursor } from "../types/api";
import { WorkshopShell, type WorkshopTabDef } from "../visualizers/WorkshopShell";
import { ToddlerFeedDinoLab } from "../visualizers/toddler/ToddlerFeedDinoLab";
import { ToddlerShapeHomeLab } from "../visualizers/toddler/ToddlerShapeHomeLab";
import { ToddlerSizeOrderLab } from "../visualizers/toddler/ToddlerSizeOrderLab";
import { ToddlerSortLab } from "../visualizers/toddler/ToddlerSortLab";

type ToddlerTab = "feed" | "sort" | "size" | "shape";
const VALID_TABS: readonly ToddlerTab[] = ["feed", "sort", "size", "shape"];

interface Props {
  child: ChildProfile;
  initialCursor?: ResumeCursor;
  starSummary?: ChildStarSummary | null;
  onBack: () => void;
}

const TABS: Array<WorkshopTabDef<ToddlerTab>> = [
  { id: "feed", title: "喂小恐龙", desc: "1–5 按数取物", artIcon: "dino" },
  { id: "sort", title: "分篮子", desc: "按颜色类别分类", artIcon: "apple" },
  { id: "size", title: "排大小", desc: "小中大排排队", artIcon: "bear" },
  { id: "shape", title: "找图形", desc: "圆方三角与方位", artIcon: "star" },
];

export function ToddlerPlaygroundView({
  child,
  initialCursor,
  starSummary,
  onBack,
}: Props): ReactElement {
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
      {activeTab === "feed" && <ToddlerFeedDinoLab childId={child.id} onStarEarned={earnStar} />}
      {activeTab === "sort" && <ToddlerSortLab childId={child.id} onStarEarned={earnStar} />}
      {activeTab === "size" && <ToddlerSizeOrderLab childId={child.id} onStarEarned={earnStar} />}
      {activeTab === "shape" && <ToddlerShapeHomeLab childId={child.id} onStarEarned={earnStar} />}
    </WorkshopShell>
  );
}
