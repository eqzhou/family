import type { ReactElement } from "react";
import { useChildStars } from "../services/useChildStars";
import { useStudioResumeTab } from "../services/useStudioResumeTab";
import type { ChildProfile, ChildStarSummary, ResumeCursor } from "../types/api";
import { WorkshopShell, type WorkshopTabDef } from "../visualizers/WorkshopShell";
import { LetterSoundsLab } from "../visualizers/english/LetterSoundsLab";
import { PhonemicEarLab } from "../visualizers/english/PhonemicEarLab";
import { SightWordsBuilderLab } from "../visualizers/english/SightWordsBuilderLab";
import { WordFamilyLab } from "../visualizers/english/WordFamilyLab";

type PhonicsTab = "ear" | "letters" | "family" | "sight";
const VALID_TABS: readonly PhonicsTab[] = ["ear", "letters", "family", "sight"];

function recommendedTabForStage(stage: string): PhonicsTab {
  const s = stage.toUpperCase();
  if (s === "E1") return "letters";
  if (s === "E2") return "family";
  if (s === "E3") return "sight";
  return "ear";
}

interface Props {
  child: ChildProfile;
  initialCursor?: ResumeCursor;
  starSummary?: ChildStarSummary | null;
  onBack: () => void;
}

export function PhonicsLabView({
  child,
  initialCursor,
  starSummary,
  onBack,
}: Props): ReactElement {
  const recommended = recommendedTabForStage(child.english_stage);
  const TABS: Array<WorkshopTabDef<PhonicsTab>> = [
    { id: "ear", title: "1阶 音素耳朵", desc: recommended === "ear" ? "推荐 · 押韵/音节" : "押韵/尾音/音节", artIcon: "cat" },
    { id: "letters", title: "2阶 字母自然音", desc: recommended === "letters" ? "推荐 · L1/L2/描红" : "A–Z 纯音/配对", artIcon: "apple" },
    { id: "family", title: "3–4阶 拼读词族", desc: recommended === "family" ? "推荐 · 40+词/Magic-E" : "CVC/拼写/Magic-E", artIcon: "hat" },
    { id: "sight", title: "5阶 高频造句", desc: recommended === "sight" ? "推荐 · 42词/明信片" : "42 词自主拼句", artIcon: "duck" },
  ];

  const [activeTab, setActiveTab] = useStudioResumeTab<PhonicsTab>({
    childId: child.id,
    studio: "phonics_lab",
    titleZh: "自然拼读屋",
    validTabs: VALID_TABS,
    defaultTab: recommended,
    initialCursor,
    formatSubtitle: (tab) => {
      const meta = TABS.find((t) => t.id === tab);
      return meta ? `正在练：${meta.title}` : "";
    },
  });
  const starState = useChildStars(child.id, starSummary);

  const handleStarEarned = () => {
    const tabMeta = TABS.find((t) => t.id === activeTab);
    starState.recordClientStar("phonics_lab", `自然拼读屋·${tabMeta?.title ?? "拼读"}`);
  };

  return (
    <WorkshopShell
      workshopTitle={`${child.display_name} · 自然拼读屋（${child.english_stage} 推荐第 ${VALID_TABS.indexOf(recommended) + 1} 站）`}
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
