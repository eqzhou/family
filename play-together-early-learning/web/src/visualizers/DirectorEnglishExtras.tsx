import { Volume2 } from "lucide-react";
import { type ReactElement, useState } from "react";
import { apiClient } from "../services/apiClient";
import { speakSequence, speakText } from "../speech/speechBridge";
import { playTapPop } from "../speech/soundEffects";

interface Props {
  childId: string;
  spokenCue: string;
  relatedVocabIds: string[];
}

function splitSentences(text: string): string[] {
  const parts = text
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  return parts.length > 0 ? parts : [text];
}

export function DirectorEnglishExtras({
  childId,
  spokenCue,
  relatedVocabIds,
}: Props): ReactElement {
  const [practicedWords, setPracticedWords] = useState<string[]>([]);

  const handleSlowSentencePlay = () => {
    playTapPop();
    const parts = splitSentences(spokenCue);
    void speakSequence(
      parts.map((sentence) => ({
        text: sentence,
        lang: "en-US" as const,
        speed: 0.78,
      })),
    );
  };

  const handleTapVocabChip = (wordId: string) => {
    playTapPop();
    void speakText(wordId, "en-US", { speed: 0.85 });
    void apiClient.practiceVocabWord(childId, wordId).catch(() => undefined);
    setPracticedWords((prev) => (prev.includes(wordId) ? prev : [...prev, wordId]));
  };

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={handleSlowSentencePlay}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#2B241E]/25 bg-[#FFF9EB] px-3.5 py-1.5 text-xs font-extrabold text-[#2B241E] hover:bg-[#F6D58E]"
        >
          <Volume2 className="h-3.5 w-3.5 text-[#D96B43]" /> 分句慢读（0.78x）
        </button>
      </div>

      {relatedVocabIds.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 rounded-2xl bg-[#FAF6EE] px-3 py-2.5">
          <span className="mr-1 text-[11px] font-extrabold text-[#68594B]">
            关联单词点读（计入词墙磨耳朵）：
          </span>
          {relatedVocabIds.map((wid) => {
            const done = practicedWords.includes(wid);
            return (
              <button
                key={wid}
                type="button"
                onClick={() => handleTapVocabChip(wid)}
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-extrabold transition active:scale-95 ${
                  done
                    ? "border-[#388660] bg-[#EBF7F0] text-[#225C3E]"
                    : "border-[#2B241E]/22 bg-white text-[#2B241E] hover:bg-[#F6D58E]"
                }`}
              >
                <Volume2 className="h-3 w-3" />
                {wid}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
