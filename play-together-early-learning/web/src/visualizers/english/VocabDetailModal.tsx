import { Mic, Star, Volume2, X } from "lucide-react";
import { type ReactElement, useEffect, useRef } from "react";
import { getLetterPhonemeTts } from "../../data/phonicsCatalog";
import { useVocabReading } from "../../services/useVocabReading";
import { speakSequence, speakText } from "../../speech/speechBridge";
import { playMarimbaStep, playTapPop } from "../../speech/soundEffects";
import type { VocabWallItem } from "../../types/api";
import { VocabPicture } from "./VocabPicture";

interface Props {
  item: VocabWallItem;
  onClose: () => void;
  onPracticeSpeak: (item: VocabWallItem, attempt: number) => void;
  onPlayWord: (item: VocabWallItem) => void;
}

export function VocabDetailModal({
  item,
  onClose,
  onPracticeSpeak,
  onPlayWord,
}: Props): ReactElement {
  const reading = useVocabReading(item.word, attempt => onPracticeSpeak(item, attempt));
  const { recording, done: matched, message: speakMsg } = reading;
  const dialogRef = useRef<HTMLDialogElement>(null);
  const exampleSentence =
    item.example_sentence_en?.trim() || `Look! I see ${item.word}! Tap the ${item.word}!`;
  const streakDots = Math.min(3, Math.max(0, item.streak ?? 0));

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  const handleSpeakSlow = () => {
    playTapPop();
    void speakText(item.word, "en-US", { speed: 0.75 });
  };

  const handleBlendCvc = () => {
    if (item.cvc_letters.length !== 3) return;
    playTapPop();
    void speakSequence([
      ...item.cvc_letters.map((ch) => ({
        text: getLetterPhonemeTts(ch),
        lang: "en-US" as const,
        style: "phonics_clear",
      })),
      { text: item.word, lang: "en-US" as const, style: "phonics_clear" },
    ]);
  };

  return (
    <dialog
      ref={dialogRef}
      onCancel={onClose}
      aria-modal="true"
      aria-label={`${item.word} 单词闪卡`}
      className="fixed inset-0 m-auto w-[calc(100%-1.5rem)] max-w-md max-h-[90dvh] overscroll-contain rounded-[28px] bg-[#FFFDF8] text-[#2B241E] backdrop:bg-[#2B241E]/50 backdrop:backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="relative flex w-full flex-col items-center gap-3 p-3 text-center sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 flex w-full flex-wrap items-center justify-between gap-1 bg-[#FFFDF8] text-xs font-extrabold">
          <span className="rounded-full bg-[#FAF6EE] px-2.5 py-1 text-[#68594B]">
            {item.stage} · 已练 {item.practiced_count} 次
          </span>
          <div className="flex items-center gap-1.5">
            {[1, 2, 3].map((idx) => (
              <Star
                key={idx}
                className={`h-4 w-4 ${
                  idx <= item.mastery_level
                    ? "fill-[#D89216] text-[#D89216]"
                    : "text-[#2B241E]/20"
                }`}
              />
            ))}
            {item.mastery_level < 3 && (
              <span className="text-[11px] text-[#68594B]">{streakDots}/3</span>
            )}
          </div>
          <button type="button" aria-label="关闭闪卡" onClick={onClose}
            className="grid size-11 place-items-center rounded-full bg-[#F3EAD8]">
            <X className="size-5" />
          </button>
        </div>

        <div className="grid w-full place-items-center rounded-3xl bg-[#FAF6EE] py-2">
          <VocabPicture item={item} size={116} />
        </div>

        <div>
          <h2 className="text-3xl font-extrabold text-[#2B241E]">{item.word}</h2>
          <p className="mt-0.5 text-sm font-bold text-[#68594B]">
            {item.phonics_sound}
            {item.visual_hint_zh ? ` · ${item.visual_hint_zh}` : ""}
          </p>
        </div>

        <fieldset disabled={recording} className="flex w-full min-w-0 flex-col items-center gap-3 disabled:opacity-60">
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => {
                playTapPop();
                onPlayWord(item);
              }}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-[#D9CFBC] bg-[#F6D58E] px-4 py-2 text-sm font-extrabold text-[#2B241E]"
            >
              <Volume2 className="h-4 w-4" /> 常速朗读
            </button>
            <button
              type="button"
              onClick={handleSpeakSlow}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-[#D9CFBC]/30 bg-[#FFF9EB] px-4 py-2 text-sm font-extrabold text-[#2B241E]"
            >
              <Volume2 className="h-4 w-4" /> 慢慢读
            </button>
          </div>

          {item.cvc_letters.length === 3 && (
            <div className="flex w-full flex-col items-center gap-2 rounded-2xl bg-[#EBF7F0] p-3">
              <span className="text-xs font-extrabold text-[#225C3E]">
                点音块听自然拼读（CVC 拆音）
              </span>
              <div className="flex flex-wrap items-center justify-center gap-1.5">
                {item.cvc_letters.map((ch, idx) => (
                  <button
                    key={`${ch}-${idx}`}
                    type="button"
                    onClick={() => {
                      playMarimbaStep(idx);
                      void speakText(getLetterPhonemeTts(ch), "en-US", {
                        style: "phonics_clear",
                      });
                    }}
                    className="flex h-12 w-12 items-center justify-center rounded-2xl border-2 border-[#2B241E] bg-white text-xl font-extrabold text-[#2B241E] active:scale-95"
                  >
                    {ch}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={handleBlendCvc}
                  className="min-h-11 rounded-full bg-[#28654C] px-3 py-2 text-xs font-extrabold text-white"
                >
                  → {item.word}
                </button>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              playTapPop();
              void speakText(exampleSentence, "en-US", { style: "story_en" });
            }}
            className="flex w-full items-center justify-center gap-2 rounded-2xl border border-[#2B241E]/18 bg-[#FAF6EE] px-4 py-2.5 text-sm font-bold text-[#2B241E] hover:bg-[#F3EAD8]"
          >
            <Volume2 className="h-4 w-4 shrink-0 text-[#D96B43]" />
            <span>{exampleSentence}</span>
          </button>
        </fieldset>

        {!matched && reading.micAvailable && (
          <button
            type="button"
            disabled={recording}
            onClick={() => void reading.record()}
            className={`tactile-btn inline-flex items-center gap-2 rounded-full border-2 border-[#2B241E] px-6 py-2.5 text-sm font-extrabold text-white ${
              recording ? "animate-pulse bg-[#D96B43]" : "bg-[#2F72B0]"
            }`}
          >
            <Mic className="h-4 w-4" />
            {recording ? "正在听你读..." : "按一下，跟着读"}
          </button>
        )}
        {!matched && reading.allowSelf && (
          <button
            type="button"
            disabled={recording}
            onClick={reading.selfConfirm}
            className="min-h-11 rounded-full bg-[#28654C] px-5 py-2 text-sm font-extrabold text-white"
          >
            我跟着读出来啦 ✓
          </button>
        )}

        {speakMsg && (
          <p
            role="status"
            className={`w-full [overflow-wrap:anywhere] rounded-xl px-3 py-2 text-xs font-extrabold ${
              matched ? "bg-[#EBF7F0] text-[#225C3E]" : "bg-[#FFF5EE] text-[#9C441F]"
            }`}
          >
            {speakMsg}
          </p>
        )}
      </div>
    </dialog>
  );
}
