import { type ReactElement, useEffect, useState } from "react";
import { apiClient } from "../services/apiClient";
import { readCursorString } from "../services/resumeUi";
import { useChildStars } from "../services/useChildStars";
import type { ChildProfile, ChildStarSummary, ResumeCursor } from "../types/api";
import { WorkshopShell, type WorkshopTabDef } from "../visualizers/WorkshopShell";
import { CompareAndShopLab } from "../visualizers/labs/CompareAndShopLab";
import { FlashSubitizeLab } from "../visualizers/labs/FlashSubitizeLab";
import { NumberLineLab } from "../visualizers/labs/NumberLineLab";
import { PlateSplitLab } from "../visualizers/labs/PlateSplitLab";

type LabTab = "flash" | "number_line" | "plate_split" | "compare_shop";

interface Props {
  child: ChildProfile;
  initialCursor?: ResumeCursor;
  starSummary?: ChildStarSummary | null;
  onBack: () => void;
}

const LAB_TABS: Array<WorkshopTabDef<LabTab>> = [
  { id: "flash", title: "快闪识数", desc: "一眼看出有几个", artIcon: "star" },
  { id: "number_line", title: "青蛙跳数轴", desc: "跳步加减与估位置", artIcon: "frog" },
  { id: "plate_split", title: "自由分盘", desc: "搬果子找全部分法", artIcon: "strawberry" },
  { id: "compare_shop", title: "比多少&商店", desc: "配对差值与买东西", artIcon: "duck" },
];

function resolveInitialTab(cursor?: ResumeCursor): LabTab {
  const raw = readCursorString(cursor, "tab");
  return LAB_TABS.some((t) => t.id === raw) ? (raw as LabTab) : "flash";
}

export function NumberSenseLabView({
  child,
  initialCursor,
  starSummary,
  onBack,
}: Props): ReactElement {
  const [activeTab, setActiveTab] = useState<LabTab>(() => resolveInitialTab(initialCursor));
  const starState = useChildStars(child.id, starSummary);

  useEffect(() => {
    const tabMeta = LAB_TABS.find((t) => t.id === activeTab);
    apiClient.upsertChildResumeSafe(child.id, "math_lab", {
      titleZh: "数感实验室",
      subtitleZh: tabMeta ? `正在玩：${tabMeta.title}` : "",
      cursor: { tab: activeTab },
    });
  }, [child.id, activeTab]);

  const earnStar = () => {
    const tabMeta = LAB_TABS.find((t) => t.id === activeTab);
    starState.recordClientStar("math_lab", `数感实验室·${tabMeta?.title ?? "探索"}`);
  };

  return (
    <WorkshopShell
      workshopTitle={`${child.display_name} · 数感实验室`}
      starLabel="数感星星"
      stars={starState.sessionStars}
      totalStars={starState.availableStars}
      cappedNote={starState.cappedNote}
      burstKey={starState.burstKey}
      tabs={LAB_TABS}
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      onBack={onBack}
    >
      {activeTab === "flash" && <FlashSubitizeLab childId={child.id} onStarEarned={earnStar} />}
      {activeTab === "number_line" && <NumberLineLab childId={child.id} onStarEarned={earnStar} />}
      {activeTab === "plate_split" && <PlateSplitLab childId={child.id} onStarEarned={earnStar} />}
      {activeTab === "compare_shop" && (
        <CompareAndShopLab childId={child.id} onStarEarned={earnStar} />
      )}
    </WorkshopShell>
  );
}
