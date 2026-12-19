import { ArrowLeft, Check, Eye, RefreshCw, Sparkles, Volume2 } from "lucide-react";
import type { ReactElement } from "react";
import { speakText } from "../../speech/speechBridge";
import { playTapPop } from "../../speech/soundEffects";
import { TokenIllustration } from "../SvgIcons";
import { FLASH_ROUND_DONE_VOICE_ZH, type FlashRoundSummary } from "./flashRoundProgress";

interface Props {
  summary: FlashRoundSummary;
  difficultyLabel: string;
  onNextRound: () => void;
  onRestBack?: () => void;
  upgradeLabel?: string;
  onUpgrade?: () => void;
  metricLabel?: string;
}

export function FlashRoundSummaryCard({
  summary,
  difficultyLabel,
  onNextRound,
  onRestBack,
  upgradeLabel,
  onUpgrade,
  metricLabel = "一眼看准",
}: Props): ReactElement {
  return (
    <div className="animate-pop mx-auto flex w-full max-w-lg flex-col items-center gap-4 rounded-3xl border-2 border-[#2B241E]/20 bg-gradient-to-br from-[#FFF9EA] via-[#FFFDF8] to-[#F3FBF6] p-5 text-center shadow-sm sm:p-6">
      <div className="flex items-center gap-2 rounded-full bg-[#DDF2E5] px-3.5 py-1 text-xs font-extrabold text-[#225C3E]">
        <Sparkles className="h-3.5 w-3.5" />
        {difficultyLabel} · 本轮小结
      </div>

      <TokenIllustration iconKey="trophy_crown" size={76} />

      <div>
        <h2 className="text-xl font-extrabold text-[#2B241E] sm:text-2xl">{summary.headlineZh}</h2>
        <p className="mt-1.5 text-sm font-semibold leading-relaxed text-[#43372C]">
          {summary.encouragementZh}
        </p>
      </div>

      <div className="w-full rounded-2xl border border-[#2B241E]/12 bg-white/90 p-3">
        <div className="mb-2 flex items-center justify-between text-xs font-extrabold text-[#68594B]">
          <span>点数字再听听</span>
          <span>{metricLabel} {summary.firstTryCount} / {summary.totalCount}</span>
        </div>
        <div className="grid grid-cols-3 gap-2 min-[400px]:grid-cols-5">
          {summary.items.map((item, idx) => (
            <button
              key={item.problemId}
              type="button"
              aria-label={`第 ${idx + 1} 题，答案 ${item.answer}，${item.firstTry ? "一眼看准" : "再看后答对"}`}
              onClick={() => {
                playTapPop();
                void speakText(item.answer, "zh-CN");
              }}
              className="flex flex-col items-center gap-1 rounded-xl border border-[#2B241E]/15 bg-[#FAF6EE] px-1 py-2 transition hover:bg-[#FCE8B2]"
            >
              <TokenIllustration iconKey={item.iconKey} size={28} />
              <span className="inline-flex items-center gap-0.5 text-sm font-extrabold text-[#2B241E]">
                {item.answer}
                {item.firstTry && <Check className="h-3 w-3 text-[#388660]" />}
              </span>
            </button>
          ))}
        </div>
      </div>

      <div className="flex w-full items-center gap-3 rounded-2xl border border-[#388660]/25 bg-[#F4FBF7] px-3.5 py-2.5 text-left">
        <Eye className="h-5 w-5 shrink-0 text-[#225C3E]" />
        <p className="flex-1 text-xs font-semibold leading-relaxed text-[#225C3E]">
          让小眼睛眨一眨、望望窗外远处 10 秒钟，想休息就回工坊，休息好了再来一轮。
        </p>
        <button
          type="button"
          aria-label="听护眼休息提示"
          onClick={() => {
            playTapPop();
            void speakText(FLASH_ROUND_DONE_VOICE_ZH, "zh-CN", { style: "story_zh" });
          }}
          className="grid size-11 shrink-0 place-items-center rounded-full border border-[#388660]/35 bg-white text-[#225C3E]"
        >
          <Volume2 className="h-4 w-4" />
        </button>
      </div>

      {upgradeLabel && onUpgrade && (
        <button
          type="button"
          onClick={() => {
            playTapPop();
            onUpgrade();
          }}
          className="tactile-btn w-full rounded-full border-[#2B241E] bg-[#DCEAF7] px-5 py-2.5 text-sm font-extrabold text-[#204E7A]"
        >
          ⚡ {upgradeLabel}
        </button>
      )}

      <div className="grid w-full grid-cols-1 gap-2.5 sm:grid-cols-2">
        {onRestBack && (
          <button
            type="button"
            onClick={() => {
              playTapPop();
              onRestBack();
            }}
            className="tactile-btn inline-flex min-h-12 items-center justify-center gap-1.5 rounded-full border-[#225C3E] bg-[#388660] px-5 py-2.5 text-sm font-extrabold text-white"
          >
            <ArrowLeft className="h-4 w-4" /> 休息一下 · 回工坊
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            playTapPop();
            onNextRound();
          }}
          className={`tactile-btn inline-flex min-h-12 items-center justify-center gap-1.5 rounded-full border-[#2B241E] bg-[#F6D58E] px-5 py-2.5 text-sm font-extrabold text-[#2B241E] ${
            onRestBack ? "" : "sm:col-span-2"
          }`}
        >
          <RefreshCw className="h-4 w-4" /> 再来 5 题 →
        </button>
      </div>
    </div>
  );
}
