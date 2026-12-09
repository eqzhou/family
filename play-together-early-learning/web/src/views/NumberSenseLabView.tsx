import { type ReactElement, useEffect, useState } from "react";
import { stopSpeaking } from "../speech/speechBridge";
import type { ChildProfile } from "../types/api";
import { WorkshopShell, type WorkshopTabDef } from "../visualizers/WorkshopShell";
import { CompareAndShopLab } from "../visualizers/labs/CompareAndShopLab";
import { FlashSubitizeLab } from "../visualizers/labs/FlashSubitizeLab";
import { NumberLineLab } from "../visualizers/labs/NumberLineLab";
import { PlateSplitLab } from "../visualizers/labs/PlateSplitLab";

type LabTab = "flash" | "number_line" | "plate_split" | "compare_shop";

interface Props {
  child: ChildProfile;
  onBack: () => void;
}

const LAB_TABS: Array<WorkshopTabDef<LabTab>> = [
  { id: "flash", title: "快闪识数", desc: "一眼看出有几个", artIcon: "star" },
  { id: "number_line", title: "青蛙跳数轴", desc: "跳步加减与估位置", artIcon: "frog" },
  { id: "plate_split", title: "自由分盘", desc: "搬果子找全部分法", artIcon: "strawberry" },
  { id: "compare_shop", title: "比多少&商店", desc: "配对差值与买东西", artIcon: "duck" },
];

export function NumberSenseLabView({ child, onBack }: Props): ReactElement {
  const [activeTab, setActiveTab] = useState<LabTab>("flash");
  const [stars, setStars] = useState<number>(0);
  const [burstKey, setBurstKey] = useState<number>(0);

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
      workshopTitle={`${child.display_name} · 数感实验室`}
      starLabel="数感星星"
      stars={stars}
      burstKey={burstKey}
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
