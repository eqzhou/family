import { type ReactElement, useEffect, useState } from "react";
import { apiClient } from "../services/apiClient";
import { readCursorString } from "../services/resumeUi";
import { useChildStars } from "../services/useChildStars";
import type { ChildProfile, ChildStarSummary, ResumeCursor } from "../types/api";
import { WorkshopShell, type WorkshopTabDef } from "../visualizers/WorkshopShell";
import { ToddlerFeedDinoLab } from "../visualizers/toddler/ToddlerFeedDinoLab";
import { ToddlerShapeHomeLab } from "../visualizers/toddler/ToddlerShapeHomeLab";
import { ToddlerSizeOrderLab } from "../visualizers/toddler/ToddlerSizeOrderLab";
import { ToddlerSortLab } from "../visualizers/toddler/ToddlerSortLab";

type ToddlerTab = "feed" | "sort" | "size" | "shape";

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

function resolveInitialTab(cursor?: ResumeCursor): ToddlerTab {
  const raw = readCursorString(cursor, "tab");
  return TABS.some((t) => t.id === raw) ? (raw as ToddlerTab) : "feed";
}

export function ToddlerPlaygroundView({
  child,
  initialCursor,
  starSummary,
  onBack,
}: Props): ReactElement {
  const [activeTab, setActiveTab] = useState<ToddlerTab>(() => resolveInitialTab(initialCursor));
  const starState = useChildStars(child.id, starSummary);

  useEffect(() => {
    const tabMeta = TABS.find((t) => t.id === activeTab);
    apiClient.upsertChildResumeSafe(child.id, "toddler_play", {
      titleZh: "宝宝数学角",
      subtitleZh: tabMeta ? `正在玩：${tabMeta.title}` : "",
      cursor: { tab: activeTab },
    });
  }, [child.id, activeTab]);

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
