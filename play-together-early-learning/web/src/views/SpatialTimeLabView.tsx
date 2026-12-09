import { type ReactElement, useEffect, useState } from "react";
import { stopSpeaking } from "../speech/speechBridge";
import type { ChildProfile } from "../types/api";
import { WorkshopShell, type WorkshopTabDef } from "../visualizers/WorkshopShell";
import { ClockLab } from "../visualizers/spatial/ClockLab";
import { HundredBoardLab } from "../visualizers/spatial/HundredBoardLab";
import { OrdinalQueueLab } from "../visualizers/spatial/OrdinalQueueLab";
import { SymmetryLab } from "../visualizers/spatial/SymmetryLab";

type SpatialTab = "ordinal" | "symmetry" | "clock" | "hundred";

interface Props {
  child: ChildProfile;
  onBack: () => void;
}

const TABS: Array<WorkshopTabDef<SpatialTab>> = [
  { id: "ordinal", title: "排队第几个", desc: "左右方位与序数", artIcon: "duck" },
  { id: "symmetry", title: "对称小画家", desc: "魔法镜子画另一半", artIcon: "studio_palette" },
  { id: "clock", title: "魔法小闹钟", desc: "整点半点拨时针", artIcon: "studio_clock" },
  { id: "hundred", title: "百数表规律", desc: "2/5/10 跳数与邻居", artIcon: "num_10" },
];

export function SpatialTimeLabView({ child, onBack }: Props): ReactElement {
  const [activeTab, setActiveTab] = useState<SpatialTab>("ordinal");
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
      workshopTitle={`${child.display_name} · 空间与时间工坊`}
      starLabel="空间星星"
      stars={stars}
      burstKey={burstKey}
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
