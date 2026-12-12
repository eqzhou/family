import { BookOpen, Eye, Mic, Volume2 } from "lucide-react";
import { type ReactElement, useEffect, useRef, useState } from "react";
import { getLetterPhonemeTts } from "../data/phonicsCatalog";
import { canUseMicrophone, recordAndTranscribe, speakText } from "../speech/speechBridge";
import { playMarimbaStep, playTapPop } from "../speech/soundEffects";
import type { EnglishActivity } from "../types/api";
import { TokenIllustration } from "./SvgIcons";

interface EnglishProps {
  activity: EnglishActivity;
  disabled: boolean;
  feedbackStatus?: "idle" | "correct" | "retry" | "guided";
  onComplete: (answer: string) => void;
}

export function EnglishActivityBoard({
  activity,
  disabled,
  feedbackStatus = "idle",
  onComplete,
}: EnglishProps): ReactElement {
  const [litLetters, setLitLetters] = useState<number[]>([]);
  const [pageIndex, setPageIndex] = useState(0);
  const [voiceMessage, setVoiceMessage] = useState("");
  const [recording, setRecording] = useState(false);
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [showWordText, setShowWordText] = useState(false);
  const mountedRef = useRef(true);
  const recordAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      recordAbortRef.current?.abort();
    };
  }, []);

  if (activity.kind === "listen_pick") {
    return (
      <div className="flex flex-col items-center gap-6">
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => void speakText(activity.spoken_english, "en-US")}
            className="inline-flex items-center gap-3 rounded-full border-2 border-[#2B241E] bg-[#F6D58E] px-7 py-3.5 text-lg font-extrabold text-[#2B241E] shadow-[0_4px_12px_rgba(43,36,30,0.1)] transition hover:scale-105"
          >
            <Volume2 className="h-6 w-6" />
            再听一遍
          </button>
          <button
            type="button"
            onClick={() => setShowWordText((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#2B241E]/30 bg-[#FAF6EE] px-4 py-2 text-xs font-extrabold text-[#68594B]"
          >
            <Eye className="h-4 w-4" /> {showWordText ? "隐藏英文（纯听音）" : "显示单词拼写"}
          </button>
        </div>

        <div className="grid w-full max-w-xl grid-cols-3 justify-items-center gap-2 sm:gap-4">
          {activity.options.map((card, cardIdx) => {
            const guided = feedbackStatus === "guided";
            const isPicked = guided ? activity.answer_word_id === card.id : pickedId === card.id;
            const ringStyle =
              isPicked && (guided || feedbackStatus === "correct")
                ? "border-[#388660] bg-[#ECF8F1] scale-105 ring-4 ring-[#388660]/25"
                : isPicked && feedbackStatus === "retry"
                  ? "animate-shake border-[#D96B43] bg-[#FFF5EE]"
                  : "border-[#2B241E] bg-[#FFFDF8] hover:-translate-y-1 hover:bg-[#FFF8E6]";
            return (
              <button
                key={card.id}
                type="button"
                aria-label={showWordText ? card.word : `图画选项 ${cardIdx + 1}`}
                disabled={disabled}
                onClick={() => {
                  playTapPop();
                  setPickedId(card.id);
                  onComplete(card.id);
                }}
                className={`flex h-32 w-full min-w-0 max-w-[176px] flex-col items-center justify-center gap-1 rounded-2xl border-2 p-1 sm:h-44 sm:gap-3 sm:p-4 [&>img]:max-w-full [&>img]:max-h-[65%] shadow-[0_6px_16px_rgba(43,36,30,0.08)] transition ${ringStyle}`}
              >
                <TokenIllustration iconKey={card.icon_key} size={90} tintHex={card.color_hex} />
                {(showWordText || (isPicked && (guided || feedbackStatus === "correct"))) && (
                  <span className="animate-pop text-sm font-extrabold sm:text-xl text-[#2B241E]">
                    {card.word}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  if (activity.kind === "cvc_blend" && activity.cvc_target) {
    const target = activity.cvc_target;
    const letters = target.cvc_letters.length === 3 ? target.cvc_letters : ["c", "a", "t"];
    const allLit = litLetters.length >= 3;

    const handleTapLetter = (idx: number, ch: string) => {
      playMarimbaStep(idx);
      void speakText(getLetterPhonemeTts(ch), "en-US", { style: "phonics_clear" });
      if (!litLetters.includes(idx)) {
        setLitLetters((prev) => [...prev, idx]);
      }
    };

    const handleVoiceRead = async () => {
      if (recording || disabled) return;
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
          setVoiceMessage("这次没听清。可以再读一次，或点「拼读完成」。");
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
      <div className="flex flex-col items-center gap-6">
        <TokenIllustration iconKey={target.icon_key} size={92} tintHex={target.color_hex} />
        <div className="flex items-center gap-4">
          {letters.map((ch, idx) => {
            const active = litLetters.includes(idx);
            return (
              <button
                key={idx}
                type="button"
                disabled={disabled || recording}
                onClick={() => handleTapLetter(idx, ch)}
                className={`flex h-20 w-20 items-center justify-center rounded-2xl border-2 border-[#2B241E] text-4xl font-extrabold transition disabled:opacity-50 ${
                  active ? "bg-[#F6D58E] scale-105" : "bg-[#FFFDF8]"
                }`}
              >
                {ch}
              </button>
            );
          })}
        </div>
        {voiceMessage && <p role="status">{voiceMessage}</p>}
        <div className="flex flex-wrap items-center justify-center gap-3">
          {canUseMicrophone() && (
            <button
              type="button"
              disabled={!allLit || recording || disabled}
              onClick={() => void handleVoiceRead()}
              className="inline-flex items-center gap-2 rounded-full border-2 border-[#2B241E] bg-[#388660] px-6 py-3 text-base font-bold text-white disabled:opacity-45"
            >
              <Mic className="h-5 w-5" />
              {recording ? "正在听你读..." : `按一下跟读 "${target.word}"`}
            </button>
          )}
          <button
            type="button"
            disabled={!allLit || disabled || recording}
            onClick={() => {
              playTapPop();
              onComplete(target.id);
            }}
            className="inline-flex items-center gap-2 rounded-full border-2 border-[#2B241E] bg-[#D96B43] px-6 py-3 text-base font-bold text-white disabled:opacity-45"
          >
            <Volume2 className="h-5 w-5" />
            拼读完成：{target.word}!
          </button>
        </div>
      </div>
    );
  }

  // 4-page i+1 micro picture book (or safe fallback if pages empty)
  const pages = activity.story_pages;
  const current = pages[pageIndex] ?? pages[0];
  if (!current) {
    return (
      <button
        type="button"
        disabled={disabled}
        onClick={() => onComplete(activity.answer_word_id)}
        className="rounded-full border-2 border-[#2B241E] bg-[#388660] px-7 py-3 text-base font-extrabold text-white"
      >
        继续下一关 →
      </button>
    );
  }
  const isLastPage = pageIndex >= pages.length - 1;

  return (
    <div className="flex w-full max-w-lg flex-col items-center gap-5">
      <div className="flex w-full flex-col items-center gap-5 rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] p-7 shadow-[0_8px_24px_rgba(43,36,30,0.08)]">
        <div className="flex w-full items-center justify-between text-sm font-bold text-[#68594B]">
          <span className="inline-flex items-center gap-1.5">
            <BookOpen className="h-4 w-4" /> Little Story Book
          </span>
          <span>
            {current.page_number} / {pages.length}
          </span>
        </div>

        <TokenIllustration
          iconKey={current.icon_key}
          size={108}
          tintHex={current.accent_color}
        />

        <div className="flex flex-wrap justify-center gap-2 text-center text-2xl font-extrabold text-[#2B241E]">
          {current.english_text.trim().split(/\s+/).map((token, idx) => {
            const spokenWord = token.replace(/^[^a-zA-Z]+|[^a-zA-Z]+$/g, "");
            const isFocus = spokenWord.toLowerCase() === current.highlight_word.toLowerCase();
            return (
              <button
                key={idx}
                type="button"
                onClick={() => void speakText(spokenWord || token, "en-US")}
                className={`rounded-lg px-2 py-0.5 transition hover:bg-[#F6D58E] ${
                  isFocus ? "bg-[#F6D58E]/70 underline decoration-2" : ""
                }`}
              >
                {token}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => void speakText(current.english_text, "en-US", { style: "story_en" })}
          className="inline-flex items-center gap-2 rounded-full border-2 border-[#2B241E] bg-[#F3EAD8] px-5 py-2 text-base font-bold text-[#2B241E]"
        >
          <Volume2 className="h-5 w-5" /> Read Page
        </button>
      </div>

      <div className="flex items-center gap-4">
        {pageIndex > 0 && (
          <button
            type="button"
            onClick={() => {
              const prev = pages[pageIndex - 1];
              setPageIndex((p) => p - 1);
              if (prev) void speakText(prev.english_text, "en-US", { style: "story_en" });
            }}
            className="rounded-full border-2 border-[#2B241E] bg-[#FFFDF8] px-5 py-2.5 font-bold"
          >
            上一页
          </button>
        )}
        {!isLastPage ? (
          <button
            type="button"
            onClick={() => {
              const next = pages[pageIndex + 1];
              setPageIndex((p) => p + 1);
              if (next) void speakText(next.english_text, "en-US", { style: "story_en" });
            }}
            className="rounded-full border-2 border-[#2B241E] bg-[#388660] px-7 py-2.5 text-base font-bold text-white"
          >
            下一页 →
          </button>
        ) : (
          <button
            type="button"
            disabled={disabled}
            onClick={() => onComplete(activity.answer_word_id)}
            className="rounded-full border-2 border-[#2B241E] bg-[#D96B43] px-7 py-2.5 text-base font-bold text-white"
          >
            读完绘本通关啦！
          </button>
        )}
      </div>
    </div>
  );
}
