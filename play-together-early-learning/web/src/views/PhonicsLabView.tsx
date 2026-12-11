import { type ReactElement, useEffect, useState } from "react";
import { apiClient } from "../services/apiClient";
import { readCursorString } from "../services/resumeUi";
import { useChildStars } from "../services/useChildStars";
import type { ChildProfile, ChildStarSummary, ResumeCursor } from "../types/api";
import { WorkshopShell, type WorkshopTabDef } from "../visualizers/WorkshopShell";
import { LetterSoundsLab } from "../visualizers/english/LetterSoundsLab";
import { PhonemicEarLab } from "../visualizers/english/PhonemicEarLab";
import { SightWordsBuilderLab } from "../visualizers/english/SightWordsBuilderLab";
import { WordFamilyLab } from "../visualizers/english/WordFamilyLab";

type PhonicsTab = "ear" | "letters" | "family" | "sight";

interface Props {
  child: ChildProfile;
  initialCursor?: ResumeCursor;
  starSummary?: ChildStarSummary | null;
  onBack: () => void;
}

const TABS: Array<WorkshopTabDef<PhonicsTab>> = [
  { id: "ear", title: "音素磨耳朵", desc: "听押韵 · 听首音", artIcon: "cat" },
  { id: "letters", title: "字母自然音", desc: "A–Z 纯正音素", artIcon: "apple" },
  { id: "family", title: "CVC 词族滑块", desc: "-at/-og/-un 拼读", artIcon: "hat" },
  { id: "sight", title: "高频词造句", desc: "24 词自主拼句", artIcon: "duck" },
];

function resolveInitialTab(cursor?: ResumeCursor): PhonicsTab {
  const raw = readCursorString(cursor, "tab");
  return TABS.some((t) => t.id === raw) ? (raw as PhonicsTab) : "ear";
}

export function PhonicsLabView({
  child,
  initialCursor,
  starSummary,
  onBack,
}: Props): ReactElement {
  const [activeTab, setActiveTab] = useState<PhonicsTab>(() => resolveInitialTab(initialCursor));
  const starState = useChildStars(child.id, starSummary);

  useEffect(() => {
    const tabMeta = TABS.find((t) => t.id === activeTab);
    apiClient.upsertChildResumeSafe(child.id, "phonics_lab", {
      titleZh: "自然拼读屋",
      subtitleZh: tabMeta ? `正在练：${tabMeta.title}` : "",
      cursor: { tab: activeTab },
    });
  }, [child.id, activeTab]);

  const handleStarEarned = () => {
    const tabMeta = TABS.find((t) => t.id === activeTab);
    starState.recordClientStar("phonics_lab", `自然拼读屋·${tabMeta?.title ?? "拼读"}`);
  };

  return (
    <WorkshopShell
      workshopTitle={`${child.display_name} · 自然拼读屋`}
      starLabel="拼读星星"
      stars={starState.sessionStars}
      totalStars={starState.availableStars}
      cappedNote={starState.cappedNote}
      burstKey={starState.burstKey}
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
