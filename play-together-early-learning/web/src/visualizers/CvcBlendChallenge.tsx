import { CheckCircle2, Mic, Volume2 } from "lucide-react";
import { type ReactElement, useEffect, useRef, useState } from "react";
import { getLetterPhonemeTts } from "../data/phonicsCatalog";
import { canUseMicrophone, recordAndTranscribe, speakSequence, speakText } from "../speech/speechBridge";
import { playMarimbaStep, playTapPop } from "../speech/soundEffects";
import type { EnglishActivity } from "../types/api";
import { TokenIllustration } from "./SvgIcons";

interface CvcBlendChallengeProps {
  activity: EnglishActivity;
  disabled: boolean;
  feedbackStatus: "idle" | "correct" | "retry" | "guided";
  onComplete: (answer: string) => void;
}

const FALLBACK_VOWELS = ["a", "e", "i", "o", "u"];
const FALLBACK_CONSONANTS = ["b", "d", "f", "g", "h", "m", "n", "p", "r", "s", "t"];

function resolveCvcChoices(letters: readonly string[], missingIdx: number, raw?: string[]): string[] {
  if (raw && raw.length >= 2) return raw.map((ch) => ch.toLowerCase());
  const target = (letters[missingIdx] ?? "c").toLowerCase();
  const pool = missingIdx === 1 ? FALLBACK_VOWELS : FALLBACK_CONSONANTS;
  const extras = pool.filter((ch) => ch !== target && !(target === "c" && ch === "k") && !(target === "k" && ch === "c")).slice(0, 2);
  return [target, ...extras].sort();
}

export function CvcBlendChallenge({
  activity,
  disabled,
  feedbackStatus,
  onComplete,
}: CvcBlendChallengeProps): ReactElement | null {
  const target = activity.cvc_target;
  const [selectedTile, setSelectedTile] = useState<string | null>(null);
  const [voiceMessage, setVoiceMessage] = useState("");
  const [recording, setRecording] = useState(false);
  const mountedRef = useRef(true);
  const recordAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      recordAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    setSelectedTile(null);
    setVoiceMessage("");
  }, [activity.activity_id]);

  useEffect(() => {
    if (feedbackStatus === "retry") {
      setSelectedTile(null);
    }
  }, [feedbackStatus]);

  if (!target) return null;

  const letters = target.cvc_letters.length === 3 ? target.cvc_letters : ["c", "a", "t"];
  const rawMissing = activity.cvc_missing_index;
  const missingIdx = typeof rawMissing === "number" && rawMissing >= 0 && rawMissing <= 2 ? rawMissing : 0;
  const choices = resolveCvcChoices(letters, missingIdx, activity.cvc_choices);
  const guidedOrSolved = feedbackStatus === "guided" || feedbackStatus === "correct";
  const displayedMissing = guidedOrSolved ? letters[missingIdx] : selectedTile;

  const handleTapKnownLetter = (idx: number, ch: string) => {
    playMarimbaStep(idx);
    void speakText(getLetterPhonemeTts(ch), "en-US", { style: "phonics_clear" });
  };

  const handlePickTile = (tile: string) => {
    if (disabled || recording || guidedOrSolved) return;
    playMarimbaStep(missingIdx);
    setSelectedTile(tile);
    setVoiceMessage("");
    void speakText(getLetterPhonemeTts(tile), "en-US", { style: "phonics_clear" });
  };

  const handleCheckBlend = () => {
    if (!selectedTile || disabled || recording || guidedOrSolved) return;
    playTapPop();
    const assembled = letters.map((ch, idx) => (idx === missingIdx ? selectedTile : ch)).join("");
    const clips = letters.map((ch, idx) => ({
      text: getLetterPhonemeTts(idx === missingIdx ? selectedTile : ch),
      lang: "en-US" as const,
      style: "phonics_clear",
    }));
    void speakSequence(clips);
    onComplete(assembled);
  };

  const handleVoiceRead = async () => {
    if (recording || disabled || guidedOrSolved) return;
    const controller = new AbortController();
    recordAbortRef.current = controller;
    setRecording(true);
    try {
      setVoiceMessage("");
      const transcript = await recordAndTranscribe(2400, { language: "en", signal: controller.signal });
      if (!mountedRef.current || controller.signal.aborted) return;
      if (transcript) {
        onComplete(transcript);
      } else {
        setVoiceMessage("这次没听清，可以再读一遍，或者选出空缺的字母拼出来！");
      }
    } finally {
      if (recordAbortRef.current === controller) {
        recordAbortRef.current = null;
      }
      if (mountedRef.current) {
        setRecording(false);
      }
    }
  };

  return (
    <div className="flex flex-col items-center gap-5">
      <TokenIllustration iconKey={target.icon_key} size={96} tintHex={target.color_hex} />

      <div className="flex items-center gap-2 sm:gap-4" aria-label="CVC 拼读词槽">
        {letters.map((ch, idx) => {
          const isBlank = idx === missingIdx;
          if (isBlank) {
            return (
              <div
                key={`slot-${idx}`}
                className={`flex size-16 items-center justify-center rounded-2xl border-2 text-4xl font-extrabold transition sm:size-20 ${
                  guidedOrSolved
                    ? "border-[#388660] bg-[#EBF7F0] text-[#225C3E] scale-105"
                    : selectedTile
                      ? "border-[#D96B43] bg-[#F6D58E] text-[#2B241E] scale-105"
                      : "border-dashed border-[#D96B43] bg-[#FFF5EE] text-[#D96B43]"
                }`}
              >
                {displayedMissing ?? "?"}
              </div>
            );
          }
          return (
            <button
              key={`slot-${idx}`}
              type="button"
              disabled={disabled || recording}
              onClick={() => handleTapKnownLetter(idx, ch)}
              className="flex size-16 items-center justify-center rounded-2xl border-2 border-[#2B241E] bg-[#FFFDF8] text-4xl font-extrabold text-[#2B241E] transition hover:bg-[#FEF6E0] active:scale-95 disabled:opacity-50 sm:size-20"
            >
              {ch}
            </button>
          );
        })}
      </div>

      <div className="flex flex-col items-center gap-2">
        <span className="text-xs font-extrabold text-[#68594B]">
          点一张字母积木补进空格里（会读出它的自然音哦）
        </span>
        <div className="flex items-center gap-3">
          {choices.map((tile) => {
            const isSelected = selectedTile === tile;
            return (
              <button
                key={tile}
                type="button"
                disabled={disabled || recording || guidedOrSolved}
                aria-pressed={isSelected}
                onClick={() => handlePickTile(tile)}
                className={`flex size-16 items-center justify-center rounded-2xl border-2 text-3xl font-extrabold shadow-xs transition active:scale-95 disabled:opacity-45 sm:size-18 ${
                  isSelected
                    ? "scale-105 border-[#2B241E] bg-[#F6D58E] text-[#2B241E] ring-4 ring-[#F6D58E]/60"
                    : "border-[#2B241E] bg-[#FAF6EE] text-[#2B241E] hover:-translate-y-0.5 hover:bg-[#FEF6E0]"
                }`}
              >
                {tile}
              </button>
            );
          })}
        </div>
      </div>

      {voiceMessage && (
        <p role="status" className="text-center text-xs font-bold text-[#68594B]">
          {voiceMessage}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => void speakText(activity.spoken_english, "en-US", { style: "phonics_clear" })}
          className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#2B241E] bg-[#FAF6EE] px-4 py-2.5 text-sm font-extrabold text-[#2B241E]"
        >
          <Volume2 className="h-4 w-4" /> 再听拼读提示
        </button>

        {canUseMicrophone() && (
          <button
            type="button"
            disabled={recording || disabled || guidedOrSolved}
            onClick={() => void handleVoiceRead()}
            className="inline-flex items-center gap-2 rounded-full border-2 border-[#2B241E] bg-[#2F72B0] px-5 py-2.5 text-sm font-extrabold text-white disabled:opacity-45"
          >
            <Mic className="h-4 w-4" />
            {recording ? "正在听你读..." : "开口读出来"}
          </button>
        )}

        <button
          type="button"
          disabled={!selectedTile || disabled || recording || guidedOrSolved}
          onClick={handleCheckBlend}
          className="inline-flex items-center gap-2 rounded-full border-2 border-[#2B241E] bg-[#388660] px-6 py-2.5 text-base font-extrabold text-white disabled:opacity-45"
        >
          <CheckCircle2 className="h-5 w-5" />
          检查拼读
        </button>
      </div>
    </div>
  );
}
