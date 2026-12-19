import { Crown, Play, RotateCcw, Sparkles, Theater } from "lucide-react";
import type { ReactElement } from "react";
import type { RoleplayScenario } from "../../types/api";
import { TokenIllustration } from "../SvgIcons";

export interface TheaterReplayLine {
  speakerZh: string;
  textEn: string;
  voice?: string;
  style?: string;
  audioBlobUrl?: string;
}

interface Props {
  scenario: RoleplayScenario;
  collectedProps: string[];
  replayLines: TheaterReplayLine[];
  replaying: boolean;
  onReplayWholePlay: () => void;
  onStartEncore: () => void;
  onReplaySameShow: () => void;
  onBackToLobby: () => void;
}

export function TheaterCurtainCall({
  scenario,
  collectedProps,
  replayLines,
  replaying,
  onReplayWholePlay,
  onStartEncore,
  onReplaySameShow,
  onBackToLobby,
}: Props): ReactElement {
  return (
    <section className="paper-card animate-pop flex flex-col items-center gap-5 rounded-3xl bg-gradient-to-b from-[#FFF8E6] via-[#FFFDF8] to-[#F4FBF7] p-6 text-center sm:p-8">
      <div className="flex items-center gap-3">
        <TokenIllustration iconKey={scenario.host_icon} size={74} />
        <TokenIllustration iconKey="trophy_crown" size={84} />
        {scenario.co_star_icon && (
          <TokenIllustration iconKey={scenario.co_star_icon} size={66} />
        )}
      </div>

      <div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#8F2525] px-4 py-1 text-xs font-extrabold text-[#FEF08A]">
          <Crown className="h-3.5 w-3.5" /> 演出圆满谢幕 · 获得剧场勋章
        </span>
        <h2 className="mt-2.5 text-2xl font-extrabold text-[#2B241E] sm:text-3xl">
          {scenario.finale_badge_zh}
        </h2>
        <p className="mt-1.5 text-base font-extrabold text-[#388660]">
          “{scenario.finale_line_en}”
        </p>
      </div>

      {collectedProps.length > 0 && (
        <div className="w-full max-w-md rounded-2xl border border-[#2B241E]/12 bg-white/90 p-3.5">
          <p className="mb-2 text-xs font-extrabold text-[#68594B]">
            本场舞台收集的纪念道具（共 {collectedProps.length} 件）
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            {collectedProps.map((icon, idx) => (
              <div
                key={`${icon}-${idx}`}
                className="animate-prop-land flex h-16 w-16 items-center justify-center rounded-2xl bg-[#FAF6EE] shadow-xs"
              >
                <TokenIllustration iconKey={icon} size={50} />
              </div>
            ))}
          </div>
        </div>
      )}

      {replayLines.length > 0 && (
        <div className="flex w-full max-w-xl flex-col gap-2 rounded-2xl border border-[#2B241E]/10 bg-[#FAF6EE]/80 p-4 text-left">
          <p className="text-xs font-extrabold text-[#68594B]">本场英语演出台本回顾</p>
          {replayLines.map((line, i) => (
            <div key={i} className="flex items-baseline gap-2 text-xs sm:text-sm">
              <span className="shrink-0 rounded-md bg-white px-2 py-0.5 font-extrabold text-[#8F2525]">
                {line.speakerZh}
                {line.audioBlobUrl ? " 🎙️" : ""}
              </span>
              <span className="font-bold text-[#2B241E]">{line.textEn}</span>
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
        <button
          type="button"
          disabled={replaying || replayLines.length === 0}
          onClick={onReplayWholePlay}
          className="tactile-btn inline-flex items-center gap-2 rounded-full border-[#2B241E] bg-[#388660] px-6 py-3 text-sm font-extrabold text-white disabled:opacity-55"
        >
          <Play className="h-4 w-4" />
          {replaying ? "正在重播整场英文好戏..." : "重听整场英文舞台剧"}
        </button>

        <button
          type="button"
          onClick={onStartEncore}
          className="tactile-btn inline-flex items-center gap-2 rounded-full border-[#2B241E] bg-[#F6D58E] px-5 py-3 text-sm font-extrabold text-[#2B241E]"
        >
          <Sparkles className="h-4 w-4 text-[#D96B43]" /> 自由加演再聊几句
        </button>

        <button
          type="button"
          onClick={onReplaySameShow}
          className="tactile-btn inline-flex items-center gap-1.5 rounded-full border-[#2B241E]/25 bg-white px-4 py-3 text-sm font-extrabold text-[#2B241E]"
        >
          <RotateCcw className="h-4 w-4" /> 再演一遍
        </button>

        <button
          type="button"
          onClick={onBackToLobby}
          className="tactile-btn inline-flex items-center gap-1.5 rounded-full border-[#2B241E]/25 bg-[#FFF5EE] px-5 py-3 text-sm font-extrabold text-[#8F2525]"
        >
          <Theater className="h-4 w-4" /> 换下一部剧目
        </button>
      </div>
    </section>
  );
}
