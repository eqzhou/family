import { type ReactElement, useEffect, useState } from "react";
import { stopSpeaking } from "../speech/speechBridge";
import type { ChildProfile } from "../types/api";
import { WorkshopShell, type WorkshopTabDef } from "../visualizers/WorkshopShell";
import { LetterSoundsLab } from "../visualizers/english/LetterSoundsLab";
import { PhonemicEarLab } from "../visualizers/english/PhonemicEarLab";
import { SightWordsBuilderLab } from "../visualizers/english/SightWordsBuilderLab";
import { WordFamilyLab } from "../visualizers/english/WordFamilyLab";

type PhonicsTab = "ear" | "letters" | "family" | "sight";

interface Props {
  child: ChildProfile;
  onBack: () => void;
}

const TABS: Array<WorkshopTabDef<PhonicsTab>> = [
  { id: "ear", title: "音素磨耳朵", desc: "听押韵 · 听首音", artIcon: "cat" },
  { id: "letters", title: "字母自然音", desc: "A–Z 纯正音素", artIcon: "apple" },
  { id: "family", title: "CVC 词族滑块", desc: "-at/-og/-un 拼读", artIcon: "hat" },
  { id: "sight", title: "高频词造句", desc: "24 词自主拼句", artIcon: "duck" },
];

export function PhonicsLabView({ child, onBack }: Props): ReactElement {
  const [activeTab, setActiveTab] = useState<PhonicsTab>("ear");
  const [stars, setStars] = useState<number>(0);
  const [burstKey, setBurstKey] = useState<number>(0);

  useEffect(() => {
    stopSpeaking();
    return () => stopSpeaking();
  }, [activeTab]);

  const handleStarEarned = () => {
    setStars((s) => s + 1);
    setBurstKey((k) => k + 1);
  };

  return (
    <WorkshopShell
      workshopTitle={`${child.display_name} · 自然拼读屋`}
      starLabel="拼读星星"
      stars={stars}
      burstKey={burstKey}
      tabs={TABS}
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      onBack={onBack}
    >
      {activeTab === "ear" && (
        <PhonemicEarLab childId={child.id} onStarEarned={handleStarEarned} />
      )}
      {activeTab === "letters" && (
        <LetterSoundsLab childId={child.id} onStarEarned={handleStarEarned} />
      )}
      {activeTab === "family" && (
        <WordFamilyLab childId={child.id} onStarEarned={handleStarEarned} />
      )}
      {activeTab === "sight" && (
        <SightWordsBuilderLab childId={child.id} onStarEarned={handleStarEarned} />
      )}
    </WorkshopShell>
  );
}
