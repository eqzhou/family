import { Mic, Sparkles, Volume2 } from "lucide-react";
import { type ReactElement, useState } from "react";
import { useVocabReading } from "../../services/useVocabReading";
import { speakText } from "../../speech/speechBridge";
import { playTapPop } from "../../speech/soundEffects";
import type { VocabWallItem } from "../../types/api";
import { VocabPicture } from "./VocabPicture";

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
  const reading = useVocabReading(target?.word ?? "", attempt => {
    if (target) onSolvedWord(target, attempt === 1, attempt);
  });
  const { recording, done: solved, message: hintText, micAvailable } = reading;

  if (!target) {
    return (
      <section className="paper-card flex flex-col items-center gap-4 rounded-3xl p-8 text-center">
        <p className="text-base font-extrabold text-[#2B241E]">当前筛选下没有可练开口说的单词哦！</p>
        <button
          type="button"
          onClick={onResetFilters}
          className="rounded-full bg-[#F6D58E] px-4 py-2.5 text-sm font-extrabold"
        >
          用全部图卡玩
        </button>
      </section>
    );
  }

  const handleListenModel = () => {
    playTapPop();
    void speakText(target.word, "en-US", { speed: 0.8 });
  };

  const handleNext = () => {
    playTapPop();
    setTarget(pickNext(pool, target.id));
    reading.reset();
  };

  return (
    <section className="paper-card flex flex-col items-center gap-3 rounded-3xl p-3 sm:gap-5 sm:p-7">
      <span className="rounded-full bg-[#FEF6E0] px-4 py-1 text-xs font-extrabold text-[#7D520A]">
        看图开口说 · {micAvailable ? "点麦克风读出英文" : "当前无麦克风，听示范跟读即可"}
      </span>

      <div className="relative flex items-center justify-center rounded-3xl bg-[#FFF4DA] px-10 py-3">
        <VocabPicture item={target} size={124} />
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
          disabled={recording}
          onClick={handleListenModel}
          className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[#F6D58E] px-4 py-2.5 text-sm font-extrabold text-[#2B241E]"
        >
          <Volume2 className="h-5 w-5" /> 听示范
        </button>

        {!solved && micAvailable && (
          <button
            type="button"
            disabled={recording}
            onClick={() => void reading.record()}
            className={`tactile-btn inline-flex min-h-11 items-center gap-2 rounded-full border-2 border-[#2B241E] px-4 py-2.5 text-sm font-extrabold text-white ${
              recording ? "animate-pulse bg-[#D96B43]" : "bg-[#2F72B0]"
            }`}
          >
            <Mic className="h-5 w-5" /> {recording ? "正在听你说..." : "开口说"}
          </button>
        )}

        {!solved && reading.allowSelf && (
          <button
            type="button"
            disabled={recording}
            onClick={reading.selfConfirm}
            className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[#28654C] px-4 py-2.5 text-sm font-extrabold text-white"
          >
            <Sparkles className="h-4 w-4" /> 我读出来啦
          </button>
        )}
      </div>

      {hintText && (
        <p
          role="status"
          className={`rounded-2xl px-4 py-2 text-center text-sm font-extrabold [overflow-wrap:anywhere] ${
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
          className="animate-pop inline-flex min-h-11 items-center gap-2 rounded-full bg-[#28654C] px-8 py-3 text-base font-extrabold text-white"
        >
          <Sparkles className="h-5 w-5" /> 下一张看图说 →
        </button>
      )}
    </section>
  );
}
