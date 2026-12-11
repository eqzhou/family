import { type ReactElement, useEffect, useState } from "react";
import { apiClient } from "../services/apiClient";
import { readCursorString } from "../services/resumeUi";
import { useChildStars } from "../services/useChildStars";
import type { ChildProfile, ChildStarSummary, ResumeCursor } from "../types/api";
import { WorkshopShell, type WorkshopTabDef } from "../visualizers/WorkshopShell";
import { ClockLab } from "../visualizers/spatial/ClockLab";
import { HundredBoardLab } from "../visualizers/spatial/HundredBoardLab";
import { OrdinalQueueLab } from "../visualizers/spatial/OrdinalQueueLab";
import { SymmetryLab } from "../visualizers/spatial/SymmetryLab";

type SpatialTab = "ordinal" | "symmetry" | "clock" | "hundred";

interface Props {
  child: ChildProfile;
  initialCursor?: ResumeCursor;
  starSummary?: ChildStarSummary | null;
  onBack: () => void;
}

const TABS: Array<WorkshopTabDef<SpatialTab>> = [
  { id: "ordinal", title: "排队第几个", desc: "左右方位与序数", artIcon: "duck" },
  { id: "symmetry", title: "对称小画家", desc: "魔法镜子画另一半", artIcon: "studio_palette" },
  { id: "clock", title: "魔法小闹钟", desc: "整点半点拨时针", artIcon: "studio_clock" },
  { id: "hundred", title: "百数表规律", desc: "2/5/10 跳数与邻居", artIcon: "num_10" },
];

function resolveInitialTab(cursor?: ResumeCursor): SpatialTab {
  const raw = readCursorString(cursor, "tab");
  return TABS.some((t) => t.id === raw) ? (raw as SpatialTab) : "ordinal";
}

export function SpatialTimeLabView({
  child,
  initialCursor,
  starSummary,
  onBack,
}: Props): ReactElement {
  const [activeTab, setActiveTab] = useState<SpatialTab>(() => resolveInitialTab(initialCursor));
  const starState = useChildStars(child.id, starSummary);

  useEffect(() => {
    const tabMeta = TABS.find((t) => t.id === activeTab);
    apiClient.upsertChildResumeSafe(child.id, "spatial_time", {
      titleZh: "空间与时间",
      subtitleZh: tabMeta ? `正在玩：${tabMeta.title}` : "",
      cursor: { tab: activeTab },
    });
  }, [child.id, activeTab]);

  const earnStar = () => {
    const tabMeta = TABS.find((t) => t.id === activeTab);
    starState.recordClientStar("spatial_time", `空间与时间·${tabMeta?.title ?? "探索"}`);
  };

  return (
    <WorkshopShell
      workshopTitle={`${child.display_name} · 空间与时间工坊`}
      starLabel="空间星星"
      stars={starState.sessionStars}
      totalStars={starState.availableStars}
      cappedNote={starState.cappedNote}
      burstKey={starState.burstKey}
      tabs={TABS}
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      onBack={onBack}
    >
      {activeTab === "ordinal" && <OrdinalQueueLab childId={child.id} onStarEarned={earnStar} />}
      {activeTab === "symmetry" && <SymmetryLab childId={child.id} onStarEarned={earnStar} />}
      {activeTab === "clock" && <ClockLab childId={child.id} onStarEarned={earnStar} />}
      {activeTab === "hundred" && <HundredBoardLab childId={child.id} onStarEarned={earnStar} />}
    </WorkshopShell>
  );
}
