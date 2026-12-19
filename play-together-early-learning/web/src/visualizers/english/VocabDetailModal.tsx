import { Mic, Star, Volume2, X } from "lucide-react";
import { type ReactElement, useEffect, useRef, useState } from "react";
import { getLetterPhonemeTts } from "../../data/phonicsCatalog";
import { heardTargetWord } from "../../services/vocabQuiz";
import {
  canUseMicrophone,
  recordAndTranscribe,
  speakSequence,
  speakText,
  stopSpeaking,
} from "../../speech/speechBridge";
import { playGentleNudge, playMarimbaStep, playSuccessChime, playTapPop } from "../../speech/soundEffects";
import type { VocabWallItem } from "../../types/api";
import { TokenIllustration } from "../SvgIcons";

interface Props {
  item: VocabWallItem;
  onClose: () => void;
  onPracticeSpeak: (item: VocabWallItem, matched: boolean) => void;
  onPlayWord: (item: VocabWallItem) => void;
}

export function VocabDetailModal({
  item,
  onClose,
  onPracticeSpeak,
  onPlayWord,
}: Props): ReactElement {
  const [recording, setRecording] = useState(false);
  const [speakMsg, setSpeakMsg] = useState("");
  const [matched, setMatched] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);

  const exampleSentence =
    item.example_sentence_en?.trim() || `Look! I see ${item.word}! Tap the ${item.word}!`;
  const streakDots = Math.min(3, Math.max(0, item.streak ?? 0));

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      abortRef.current?.abort();
      stopSpeaking();
    };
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

  const handleMicPractice = async () => {
    if (recording) return;
    const controller = new AbortController();
    abortRef.current = controller;
    setRecording(true);
    setSpeakMsg("正在听你大声读出来…");
    try {
      const heard = await recordAndTranscribe(2800, { language: "en", signal: controller.signal });
      if (!mountedRef.current || controller.signal.aborted) return;
      if (heardTargetWord(heard, item.word)) {
        playSuccessChime();
        setMatched(true);
        setSpeakMsg(`读得真清楚！“${item.word}” 记入开口打卡啦！`);
        onPracticeSpeak(item, true);
        void speakText(`Awesome! ${item.word}!`, "en-US");
      } else {
        playGentleNudge();
        setSpeakMsg(
          heard
            ? `听到 “${heard}” 啦，再听一遍慢读，一起试一次 “${item.word}”！`
            : "声音有点轻，靠得近一点再读一次也很棒哦！",
        );
        onPracticeSpeak(item, false);
        void speakText(item.word, "en-US", { speed: 0.75 });
      }
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      if (mountedRef.current) setRecording(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${item.word} 单词闪卡`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#2B241E]/50 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="paper-card animate-pop relative flex w-full max-w-md flex-col items-center gap-4 rounded-[28px] border-2 border-[#2B241E] bg-[#FFFDF8] p-5 text-center sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          aria-label="关闭闪卡"
          onClick={onClose}
          className="absolute right-3.5 top-3.5 flex h-9 w-9 items-center justify-center rounded-full border border-[#2B241E]/20 bg-[#FAF6EE] text-[#2B241E] hover:bg-[#F3EAD8]"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex w-full items-center justify-between pr-10 text-xs font-extrabold">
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
        </div>

        <div className="relative flex items-center justify-center rounded-3xl border-2 border-[#2B241E]/15 bg-[#FAF6EE] px-8 py-4">
          <TokenIllustration iconKey={item.icon_key} size={118} tintHex={item.color_hex} />
          {item.badge_emoji && (
            <span
              className="absolute -bottom-2 -right-2 flex h-11 w-11 items-center justify-center rounded-full border-2 border-[#2B241E] bg-white text-2xl shadow-sm"
              aria-hidden="true"
            >
              {item.badge_emoji}
            </span>
          )}
        </div>

        <div>
          <h2 className="text-3xl font-extrabold text-[#2B241E]">{item.word}</h2>
          <p className="mt-0.5 text-sm font-bold text-[#68594B]">
            {item.phonics_sound}
            {item.visual_hint_zh ? ` · ${item.visual_hint_zh}` : ""}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => {
              playTapPop();
              onPlayWord(item);
            }}
            className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#2B241E] bg-[#F6D58E] px-4 py-2 text-sm font-extrabold text-[#2B241E]"
          >
            <Volume2 className="h-4 w-4" /> 常速朗读
          </button>
          <button
            type="button"
            onClick={handleSpeakSlow}
            className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#2B241E]/30 bg-[#FFF9EB] px-4 py-2 text-sm font-extrabold text-[#2B241E]"
          >
            <Volume2 className="h-4 w-4" /> 慢速 0.75x
          </button>
        </div>

        {item.cvc_letters.length === 3 && (
          <div className="flex w-full flex-col items-center gap-2 rounded-2xl bg-[#EBF7F0] p-3">
            <span className="text-xs font-extrabold text-[#225C3E]">
              点音块听自然拼读（CVC 拆音）
            </span>
            <div className="flex items-center gap-2">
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
                className="rounded-full border-2 border-[#2B241E] bg-[#388660] px-3.5 py-2 text-xs font-extrabold text-white"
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

        {canUseMicrophone() ? (
          <button
            type="button"
            disabled={recording}
            onClick={() => void handleMicPractice()}
            className={`tactile-btn inline-flex items-center gap-2 rounded-full border-2 border-[#2B241E] px-6 py-2.5 text-sm font-extrabold text-white ${
              recording ? "animate-pulse bg-[#D96B43]" : "bg-[#2F72B0]"
            }`}
          >
            <Mic className="h-4 w-4" />
            {recording ? "正在听你读..." : "麦克风跟读打卡"}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              playSuccessChime();
              setMatched(true);
              setSpeakMsg("没有麦克风也没关系，大声跟着读出来同样棒！");
              onPracticeSpeak(item, true);
            }}
            className="rounded-full border-2 border-[#2B241E] bg-[#388660] px-6 py-2 text-sm font-extrabold text-white"
          >
            我跟着读出来啦 ✓
          </button>
        )}

        {speakMsg && (
          <p
            role="status"
            className={`w-full rounded-xl px-3 py-2 text-xs font-extrabold ${
              matched ? "bg-[#EBF7F0] text-[#225C3E]" : "bg-[#FFF5EE] text-[#9C441F]"
            }`}
          >
            {speakMsg}
          </p>
        )}
      </div>
    </div>
  );
}
