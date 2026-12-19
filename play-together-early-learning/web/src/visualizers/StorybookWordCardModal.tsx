import { BookmarkPlus, Check, Volume2, X } from "lucide-react";
import { type ReactElement, useEffect, useState } from "react";
import { apiClient } from "../services/apiClient";
import { speakText } from "../speech/speechBridge";
import type { VocabWallItem } from "../types/api";

interface Props {
  childId: string;
  word: string;
  vocabMatch: VocabWallItem | null;
  voice: string;
  onClose: () => void;
}

export function StorybookWordCardModal({
  childId,
  word,
  vocabMatch,
  voice,
  onClose,
}: Props): ReactElement {
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState("");

  useEffect(() => {
    void speakText(word, "en-US", { voice, speed: 0.85 });
  }, [word, voice]);

  const handleAddToWall = async () => {
    if (busy || saved || !vocabMatch) return;
    setBusy(true);
    setSaveError("");
    try {
      await apiClient.practiceVocabWord(childId, vocabMatch.id);
      setSaved(true);
    } catch (err: unknown) {
      setSaveError(err instanceof Error ? err.message : "加入单词墙失败，请重试");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`单词卡 ${word}`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1D1814]/65 p-4 backdrop-blur-xs"
    >
      <div className="flex w-full max-w-sm flex-col gap-3 rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-2">
          <div>
            <span className="text-[11px] font-extrabold text-[#388660]">
              {vocabMatch ? "核心词库高亮词" : "绘本生词小卡"}
            </span>
            <h3 className="text-2xl font-extrabold text-[#2B241E]">{word}</h3>
            {vocabMatch?.phonics_sound && (
              <p className="text-xs font-bold text-[#68594B]">{vocabMatch.phonics_sound}</p>
            )}
          </div>
          <button
            type="button"
            aria-label="关闭单词卡"
            onClick={onClose}
            className="rounded-full p-1.5 hover:bg-[#FAF6EE]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="rounded-2xl bg-[#FAF6EE] p-3.5 text-sm font-bold text-[#43372C]">
          {vocabMatch ? (
            <>
              <p>
                {vocabMatch.badge_emoji ? `${vocabMatch.badge_emoji} ` : ""}
                {vocabMatch.visual_hint_zh || `分类：${vocabMatch.category}`}
              </p>
              {vocabMatch.example_sentence_en && (
                <p className="mt-1.5 text-xs font-semibold italic text-[#68594B]">
                  {vocabMatch.example_sentence_en}
                </p>
              )}
            </>
          ) : (
            <p className="text-xs font-semibold text-[#68594B]">
              点下方喇叭慢速跟读，也可以加入单词墙记录，方便后续一起巩固复习。
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void speakText(word, "en-US", { voice, speed: 0.95 })}
            className="inline-flex flex-1 items-center justify-center gap-1 rounded-full border border-[#2B241E] bg-[#F6D58E] px-3 py-2 text-xs font-extrabold"
          >
            <Volume2 className="h-3.5 w-3.5" /> 常速读
          </button>
          <button
            type="button"
            onClick={() => void speakText(word, "en-US", { voice, speed: 0.72 })}
            className="inline-flex flex-1 items-center justify-center gap-1 rounded-full border border-[#2B241E]/30 bg-white px-3 py-2 text-xs font-extrabold"
          >
            <Volume2 className="h-3.5 w-3.5 text-[#388660]" /> 慢速读
          </button>
        </div>

        {saveError && (
          <p className="text-center text-xs font-bold text-[#D96B43]" role="alert">
            {saveError}
          </p>
        )}
        {vocabMatch ? (
          <button
            type="button"
            disabled={busy || saved}
            onClick={() => void handleAddToWall()}
            className="inline-flex items-center justify-center gap-1.5 rounded-full border-2 border-[#2B241E] bg-[#388660] px-4 py-2 text-xs font-extrabold text-white disabled:opacity-75"
          >
            {saved ? <Check className="h-4 w-4" /> : <BookmarkPlus className="h-4 w-4" />}
            {saved ? "已加入单词墙巩固！" : busy ? "记录中…" : "加入单词墙巩固"}
          </button>
        ) : (
          <p className="text-center text-[11px] font-bold text-[#68594B]">
            该词暂未收录在核心单词墙，可先点上方喇叭慢速跟读哦！
          </p>
        )}
      </div>
    </div>
  );
}
