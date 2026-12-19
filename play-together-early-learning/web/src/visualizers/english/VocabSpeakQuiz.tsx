import { Mic, Sparkles, Volume2 } from "lucide-react";
import { type ReactElement, useEffect, useRef, useState } from "react";
import { heardTargetWord } from "../../services/vocabQuiz";
import {
  canUseMicrophone,
  recordAndTranscribe,
  speakText,
  stopSpeaking,
} from "../../speech/speechBridge";
import { playGentleNudge, playSuccessChime, playTapPop } from "../../speech/soundEffects";
import type { VocabWallItem } from "../../types/api";
import { TokenIllustration } from "../SvgIcons";

interface Props {
  pool: VocabWallItem[];
  onSolvedWord: (word: VocabWallItem, firstTry: boolean, attemptNumber: number) => void;
  onResetFilters: () => void;
}

function pickNext(pool: readonly VocabWallItem[], prevId?: string): VocabWallItem | null {
  if (pool.length === 0) return null;
  const filtered = pool.filter((w) => w.id !== prevId);
  const src = filtered.length > 0 ? filtered : pool;
  return src[Math.floor(Math.random() * src.length)] ?? null;
}

export function VocabSpeakQuiz({
  pool,
  onSolvedWord,
  onResetFilters,
}: Props): ReactElement {
  const [target, setTarget] = useState<VocabWallItem | null>(() => pickNext(pool));
  const [recording, setRecording] = useState(false);
  const [solved, setSolved] = useState(false);
  const [attempts, setAttempts] = useState(0);
  const [hintText, setHintText] = useState("");
  const abortRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);
  const micAvailable = canUseMicrophone();

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      abortRef.current?.abort();
      stopSpeaking();
    };
  }, []);

  if (!target) {
    return (
      <section className="paper-card flex flex-col items-center gap-4 rounded-3xl p-8 text-center">
        <p className="text-base font-extrabold text-[#2B241E]">当前筛选下没有可练开口说的单词哦！</p>
        <button
          type="button"
          onClick={onResetFilters}
          className="rounded-full border-2 border-[#2B241E] bg-[#F6D58E] px-6 py-2.5 text-sm font-extrabold"
        >
          查看全部词卡 →
        </button>
      </section>
    );
  }

  const handleListenModel = () => {
    playTapPop();
    void speakText(target.word, "en-US", { speed: 0.8 });
  };

  const handleSpeakAttempt = async () => {
    if (recording || solved) return;
    const nextAttempt = attempts + 1;
    setAttempts(nextAttempt);
    const controller = new AbortController();
    abortRef.current = controller;
    setRecording(true);
    setHintText("正在认真听你说英文…");
    try {
      const heard = await recordAndTranscribe(2800, { language: "en", signal: controller.signal });
      if (!mountedRef.current || controller.signal.aborted) return;
      if (heardTargetWord(heard, target.word)) {
        playSuccessChime();
        setSolved(true);
        setHintText(`太棒啦！清晰读出了 “${target.word}”！`);
        onSolvedWord(target, nextAttempt === 1, nextAttempt);
        void speakText(`Awesome! ${target.word}!`, "en-US");
      } else {
        playGentleNudge();
        setHintText(
          heard
            ? `听到 “${heard}” 啦～再点「听示范」跟着说一遍 “${target.word}”！`
            : "没听清哦，大声一点再试一次，或者先听示范～",
        );
        void speakText(target.word, "en-US", { speed: 0.75 });
      }
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      if (mountedRef.current) setRecording(false);
    }
  };

  const handleSelfConfirm = () => {
    if (solved) return;
    const nextAttempt = attempts + 1;
    setAttempts(nextAttempt);
    playSuccessChime();
    setSolved(true);
    setHintText(`真勇敢！大声读出 “${target.word}”！`);
    onSolvedWord(target, true, nextAttempt);
    void speakText(`Yay! ${target.word}!`, "en-US");
  };

  const handleNext = () => {
    playTapPop();
    setTarget(pickNext(pool, target.id));
    setSolved(false);
    setAttempts(0);
    setHintText("");
  };

  return (
    <section className="paper-card flex flex-col items-center gap-5 rounded-3xl p-5 sm:p-7">
      <span className="rounded-full bg-[#FEF6E0] px-4 py-1 text-xs font-extrabold text-[#7D520A]">
        看图开口说 · {micAvailable ? "点麦克风读出英文" : "当前无麦克风，听示范跟读即可"}
      </span>

      <div className="relative flex items-center justify-center rounded-3xl border-2 border-[#2B241E] bg-[#FFF9EB] px-10 py-6">
        <TokenIllustration iconKey={target.icon_key} size={124} tintHex={target.color_hex} />
        {target.badge_emoji && (
          <span
            className="absolute -bottom-2 -right-2 flex h-11 w-11 items-center justify-center rounded-full border-2 border-[#2B241E] bg-white text-2xl shadow-sm"
            aria-hidden="true"
          >
            {target.badge_emoji}
          </span>
        )}
      </div>

      <div className="text-center">
        <p className="text-2xl font-extrabold text-[#2B241E]">
          {solved ? target.word : "它用英文怎么说？"}
        </p>
        {target.visual_hint_zh && !solved && (
          <p className="mt-1 text-xs font-bold text-[#68594B]">小提示：{target.visual_hint_zh}</p>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={handleListenModel}
          className="inline-flex items-center gap-2 rounded-full border-2 border-[#2B241E] bg-[#F6D58E] px-5 py-2.5 text-sm font-extrabold text-[#2B241E]"
        >
          <Volume2 className="h-5 w-5" /> 听示范音
        </button>

        {!solved && micAvailable && (
          <button
            type="button"
            disabled={recording}
            onClick={() => void handleSpeakAttempt()}
            className={`tactile-btn inline-flex items-center gap-2 rounded-full border-2 border-[#2B241E] px-6 py-2.5 text-sm font-extrabold text-white ${
              recording ? "animate-pulse bg-[#D96B43]" : "bg-[#2F72B0]"
            }`}
          >
            <Mic className="h-5 w-5" /> {recording ? "正在听你说..." : "按一下开口说"}
          </button>
        )}

        {!solved && !micAvailable && (
          <button
            type="button"
            onClick={handleSelfConfirm}
            className="inline-flex items-center gap-2 rounded-full border-2 border-[#2B241E] bg-[#388660] px-6 py-2.5 text-sm font-extrabold text-white"
          >
            <Sparkles className="h-4 w-4" /> 我读出来啦
          </button>
        )}
      </div>

      {hintText && (
        <p
          role="status"
          className={`rounded-2xl px-4 py-2 text-center text-sm font-extrabold ${
            solved ? "bg-[#EBF7F0] text-[#225C3E]" : "bg-[#FFF5EE] text-[#9C441F]"
          }`}
        >
          {hintText}
        </p>
      )}

      {solved && (
        <button
          type="button"
          onClick={handleNext}
          className="animate-pop inline-flex items-center gap-2 rounded-full border-2 border-[#2B241E] bg-[#388660] px-8 py-3 text-base font-extrabold text-white"
        >
          <Sparkles className="h-5 w-5" /> 下一张看图说 →
        </button>
      )}
    </section>
  );
}
