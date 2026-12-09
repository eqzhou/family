import { type ReactElement, useEffect, useState } from "react";
import { stopSpeaking } from "../speech/speechBridge";
import type { ChildProfile } from "../types/api";
import { WorkshopShell, type WorkshopTabDef } from "../visualizers/WorkshopShell";
import { ToddlerFeedDinoLab } from "../visualizers/toddler/ToddlerFeedDinoLab";
import { ToddlerShapeHomeLab } from "../visualizers/toddler/ToddlerShapeHomeLab";
import { ToddlerSizeOrderLab } from "../visualizers/toddler/ToddlerSizeOrderLab";
import { ToddlerSortLab } from "../visualizers/toddler/ToddlerSortLab";

type ToddlerTab = "feed" | "sort" | "size" | "shape";

interface Props {
  child: ChildProfile;
  onBack: () => void;
}

const TABS: Array<WorkshopTabDef<ToddlerTab>> = [
  { id: "feed", title: "喂小恐龙", desc: "1–5 按数取物", artIcon: "dino" },
  { id: "sort", title: "分篮子", desc: "按颜色类别分类", artIcon: "apple" },
  { id: "size", title: "排大小", desc: "小中大排排队", artIcon: "bear" },
  { id: "shape", title: "找图形", desc: "圆方三角与方位", artIcon: "star" },
];

export function ToddlerPlaygroundView({ child, onBack }: Props): ReactElement {
  const [activeTab, setActiveTab] = useState<ToddlerTab>("feed");
  const [stars, setStars] = useState(0);
  const [burstKey, setBurstKey] = useState(0);

  useEffect(() => {
    stopSpeaking();
    return () => stopSpeaking();
  }, [activeTab]);

  const earnStar = () => {
    setStars((s) => s + 1);
    setBurstKey((k) => k + 1);
  };

  return (
    <WorkshopShell
      workshopTitle={`${child.display_name} · 宝宝数学启蒙角`}
      starLabel="宝宝星星"
      stars={stars}
      burstKey={burstKey}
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
