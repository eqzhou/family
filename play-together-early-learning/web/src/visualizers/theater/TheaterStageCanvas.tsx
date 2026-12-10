import { Eye, Sparkles, Volume2 } from "lucide-react";
import type { ReactElement } from "react";
import type { HostEmotion, RoleplayScenario, TheaterAct } from "../../types/api";
import { TokenIllustration } from "../SvgIcons";
import { TheaterStageBackdrop } from "./TheaterStageBackdrop";

interface Props {
  scenario: RoleplayScenario;
  activeAct: TheaterAct;
  actNumber: number;
  encoreMode: boolean;
  curtainKey: number;
  speaking: boolean;
  hostEmotion: HostEmotion;
  activePromptEn: string;
  stageActionZh: string;
  coStarLineEn: string;
  collectedProps: string[];
  showParentHint: boolean;
  onReplayPrompt: () => void;
  onSpeakCue?: () => void;
  onSpeakWord: (word: string) => void;
  onToggleParentHint: () => void;
}

const EMOTION_BADGE: Record<HostEmotion, string> = {
  happy: "开心互动中",
  excited: "超级兴奋！",
  surprised: "哇，好惊喜！",
  proud: "为你鼓掌！",
  cozy: "暖暖陪伴中",
};

export function TheaterStageCanvas({
  scenario,
  activeAct,
  actNumber,
  encoreMode,
  curtainKey,
  speaking,
  hostEmotion,
  activePromptEn,
  stageActionZh,
  coStarLineEn,
  collectedProps,
  showParentHint,
  onReplayPrompt,
  onSpeakCue,
  onSpeakWord,
  onToggleParentHint,
}: Props): ReactElement {
  const showCoStar = Boolean(scenario.co_star_icon && (actNumber >= 2 || coStarLineEn));
  const cueText = stageActionZh || activeAct.stage_cue_zh;

  return (
    <div className="flex flex-col gap-3">
      {/* Clean Theater Marquee & Controls Bar ABOVE the Stage (zero overlap with scenery/curtains) */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 px-1">
        <div className="flex flex-wrap items-center gap-1.5">
          {encoreMode ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#8F2525] px-3.5 py-1 text-xs font-extrabold text-[#FEF08A] shadow-xs">
              <Sparkles className="h-3.5 w-3.5" /> 自由加演 Encore
            </span>
          ) : (
            scenario.acts.map((act) => {
              const isCurrent = act.act_number === actNumber;
              const isDone = act.act_number < actNumber;
              return (
                <span
                  key={act.act_number}
                  className={`rounded-full px-3 py-1 text-xs font-extrabold transition ${
                    isCurrent
                      ? "bg-[#8F2525] text-[#FEF08A] shadow-xs"
                      : isDone
                        ? "bg-[#388660] text-white"
                        : "border border-[#2B241E]/14 bg-[#FFFDF8] text-[#68594B]"
                  }`}
                >
                  第 {act.act_number} 幕 · {act.act_title_zh}
                </span>
              );
            })
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label="再听角色台词"
            onClick={onReplayPrompt}
            className="tactile-btn inline-flex items-center gap-1.5 rounded-full border-[#2B241E] bg-[#F6D58E] px-3.5 py-1.5 text-xs font-extrabold text-[#2B241E]"
          >
            <Volume2 className="h-4 w-4" /> 再听一遍
          </button>
          <button
            type="button"
            onClick={onToggleParentHint}
            className="inline-flex items-center gap-1 rounded-full border border-[#2B241E]/22 bg-[#FFFDF8] px-3 py-1.5 text-xs font-extrabold text-[#2B241E] shadow-2xs hover:bg-[#FFF9EB]"
          >
            <Eye className="h-3.5 w-3.5 text-[#D96B43]" />
            {showParentHint ? "隐藏提示" : "爸妈提示"}
          </button>
        </div>
      </div>

      {showParentHint && (
        <p className="rounded-2xl border border-[#2B241E]/14 bg-[#FFFDF8] px-4 py-2.5 text-xs font-bold text-[#5C4E41] shadow-2xs">
          爸妈引导：{activeAct.parent_hint_zh}
        </p>
      )}

      {/* Proscenium Wooden Stage Box */}
      <div className="relative overflow-hidden rounded-[26px] border-4 border-[#5A211F] shadow-[0_14px_34px_-10px_rgba(74,36,24,0.34)]">
        <TheaterStageBackdrop theme={scenario.stage_theme} curtainKey={curtainKey} />

        {/* Safe inset padding strictly clears the slim side wings and top awning */}
        <div className="relative z-20 flex flex-col gap-4 px-6 pb-5 pt-14 sm:px-10 sm:pb-6 sm:pt-14">
          {/* Stage Narrator Direction Pill (tap to hear warm Chinese stage narrator) */}
          <button
            type="button"
            aria-label="听舞台旁白"
            onClick={() => onSpeakCue?.()}
            className="inline-flex self-start items-center gap-1.5 rounded-full border border-[#2B241E]/12 bg-[#FFFDF8]/92 px-3.5 py-1 text-left text-xs font-extrabold text-[#5C4E41] shadow-xs backdrop-blur-xs transition hover:bg-[#FEF6E0] active:scale-98"
          >
            <Volume2 className="h-3.5 w-3.5 shrink-0 text-[#D96B43]" />
            <span>舞台旁白：{cueText}</span>
          </button>

          {/* Storybook Dialogue Speech Bubble with Pointer Tail toward the Host */}
          <div className="relative rounded-[24px] border-2 border-[#2B241E]/20 bg-[#FFFDF8]/96 px-4 py-3.5 shadow-[0_10px_24px_-10px_rgba(43,36,30,0.22)] sm:px-6 sm:py-4">
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-xs font-extrabold text-[#68594B]">
              <span>
                {scenario.host_name_zh}（{scenario.host_name_en}）
              </span>
              <span className="rounded-full bg-[#FEF6E0] px-2.5 py-0.5 text-[11px] text-[#7D520A]">
                {EMOTION_BADGE[hostEmotion]} · 点单词慢读
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5 text-lg font-extrabold leading-relaxed text-[#2B241E] sm:text-2xl">
              {activePromptEn
                .trim()
                .split(/\s+/)
                .map((tok, i) => {
                  const clean = tok.replace(/^[^a-zA-Z']+|[^a-zA-Z']+$/g, "");
                  return (
                    <button
                      key={`${tok}-${i}`}
                      type="button"
                      onClick={() => onSpeakWord(clean || tok)}
                      className="rounded-lg px-1.5 py-0.5 transition hover:bg-[#F6D58E]"
                    >
                      {tok}
                    </button>
                  );
                })}
            </div>
            {/* Bubble speech tail pointing down-left toward the main host actor */}
            <div
              aria-hidden="true"
              className="absolute -bottom-2.5 left-12 h-5 w-5 rotate-45 rounded-br-sm border-b-2 border-r-2 border-[#2B241E]/20 bg-[#FFFDF8]"
            />
          </div>

          {/* Live Puppet Actors & Collected Stage Props on the Wooden Stage Floor */}
          <div className="mt-1 flex min-h-[132px] flex-wrap items-end justify-between gap-3 px-1 pt-2">
            {/* Main Host Actor with Ground Contact Shadow */}
            <div className="relative flex flex-col items-center">
              <div
                className={`relative z-10 ${
                  speaking || hostEmotion === "excited" ? "animate-actor-bob" : "animate-float-slow"
                }`}
              >
                <TokenIllustration iconKey={scenario.host_icon} size={108} />
              </div>
              <span
                aria-hidden="true"
                className="-mt-2 h-3 w-20 rounded-full bg-[#2B241E]/28 blur-[2px]"
              />
            </div>

            {/* Center Collected Stage Props Display */}
            <div className="flex flex-1 flex-wrap items-end justify-center gap-2.5 pb-1.5">
              {collectedProps.length === 0 ? (
                <span className="rounded-full bg-[#FFFDF8]/90 px-3.5 py-1.5 text-xs font-extrabold text-[#68594B] shadow-xs">
                  开口或点图卡，收集舞台道具！
                </span>
              ) : (
                collectedProps.map((propIcon, idx) => (
                  <div
                    key={`${propIcon}-${idx}`}
                    className="animate-prop-land flex flex-col items-center"
                  >
                    <div className="flex h-15 w-15 items-center justify-center rounded-2xl border-2 border-[#F6D58E] bg-[#FFFDF8]/96 shadow-md">
                      <TokenIllustration iconKey={propIcon} size={44} />
                    </div>
                    <span
                      aria-hidden="true"
                      className="mt-0.5 h-2 w-10 rounded-full bg-[#2B241E]/28 blur-[1.5px]"
                    />
                  </div>
                ))
              )}
            </div>

            {/* Co-Star Actor Entering from Right Wing */}
            {showCoStar && scenario.co_star_icon && (
              <div className="animate-pop relative flex flex-col items-center gap-1">
                {coStarLineEn && (
                  <span className="max-w-[175px] rounded-2xl border border-[#2B241E]/20 bg-[#FEF6E0] px-3 py-1 text-center text-xs font-extrabold text-[#2B241E] shadow-xs">
                    {scenario.co_star_name_zh}：“{coStarLineEn}”
                  </span>
                )}
                <div
                  className={`relative z-10 ${
                    coStarLineEn ? "animate-actor-bob" : "animate-float-slow"
                  }`}
                >
                  <TokenIllustration iconKey={scenario.co_star_icon} size={86} />
                </div>
                <span
                  aria-hidden="true"
                  className="-mt-2 h-2.5 w-16 rounded-full bg-[#2B241E]/26 blur-[2px]"
                />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
