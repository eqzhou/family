import { Eye, Sparkles, Volume2 } from "lucide-react";
import type { ReactElement } from "react";
import type { HostEmotion, RoleplayScenario, TheaterAct } from "../../types/api";
import { TokenIllustration } from "../SvgIcons";
import { isDarkStageTheme, TheaterStageBackdrop } from "./TheaterStageBackdrop";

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
  onSpeakWord,
  onToggleParentHint,
}: Props): ReactElement {
  const darkStage = isDarkStageTheme(scenario.stage_theme);
  const showCoStar = Boolean(scenario.co_star_icon && (actNumber >= 2 || coStarLineEn));
  const cueText = stageActionZh || activeAct.stage_cue_zh;

  return (
    <div className="relative overflow-hidden rounded-[26px] border-4 border-[#5A211F] shadow-[0_14px_34px_-10px_rgba(74,36,24,0.34)]">
      <TheaterStageBackdrop theme={scenario.stage_theme} curtainKey={curtainKey} />

      <div className="relative z-10 flex flex-col gap-4 px-4 pb-5 pt-8 sm:px-7 sm:pb-6 sm:pt-9">
        {/* Top Act Marquee Bar & Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {encoreMode ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#8F2525] px-3 py-1 text-xs font-extrabold text-[#FEF08A] shadow-xs">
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
                          : darkStage
                            ? "bg-white/20 text-white/90"
                            : "bg-white/75 text-[#68594B]"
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
              className="tactile-btn flex h-10 w-10 items-center justify-center rounded-full border-[#2B241E] bg-[#F6D58E] text-[#2B241E]"
            >
              <Volume2 className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={onToggleParentHint}
              className="inline-flex items-center gap-1 rounded-full border border-[#2B241E]/25 bg-white/92 px-3 py-1.5 text-xs font-extrabold text-[#2B241E] shadow-xs"
            >
              <Eye className="h-3.5 w-3.5 text-[#D96B43]" />
              {showParentHint ? "隐藏提示" : "爸妈提示"}
            </button>
          </div>
        </div>

        {/* Stage Narrator Direction Banner */}
        <div className="self-start rounded-full bg-white/90 px-3.5 py-1 text-xs font-extrabold text-[#5C4E41] shadow-xs backdrop-blur-xs">
          舞台旁白：{cueText}
        </div>

        {showParentHint && (
          <p className="rounded-2xl border border-[#2B241E]/15 bg-white/94 px-4 py-2 text-xs font-bold text-[#5C4E41]">
            爸妈引导：{activeAct.parent_hint_zh}
          </p>
        )}

        {/* Dialogue Bubble with clickable word-by-word slow reading */}
        <div className="relative rounded-3xl border-2 border-[#2B241E]/85 bg-white/95 px-4 py-3.5 shadow-md sm:px-5 sm:py-4">
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-xs font-extrabold text-[#68594B]">
            <span>
              {scenario.host_name_zh}（{scenario.host_name_en}）
            </span>
            <span className="rounded-full bg-[#FEF6E0] px-2.5 py-0.5 text-[11px] text-[#7D520A]">
              {EMOTION_BADGE[hostEmotion]} · 点单词慢读
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5 text-lg font-extrabold leading-snug text-[#2B241E] sm:text-2xl">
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
        </div>

        {/* Live Puppet Actors & Collected Stage Props on the Wooden Deck */}
        <div className="mt-1 flex min-h-[128px] flex-wrap items-end justify-between gap-3 px-2 pt-2">
          {/* Main Host Actor */}
          <div className="flex items-end gap-2">
            <div className={speaking || hostEmotion === "excited" ? "animate-actor-bob" : "animate-float-slow"}>
              <TokenIllustration iconKey={scenario.host_icon} size={108} />
            </div>
          </div>

          {/* Center Collected Stage Props */}
          <div className="flex flex-1 flex-wrap items-end justify-center gap-2 pb-1">
            {collectedProps.length === 0 ? (
              <span className="rounded-full bg-[#FFFDF8]/85 px-3 py-1 text-[11px] font-extrabold text-[#68594B] shadow-xs">
                开口或点图卡，收集舞台道具！
              </span>
            ) : (
              collectedProps.map((propIcon, idx) => (
                <div
                  key={`${propIcon}-${idx}`}
                  className="animate-prop-land flex h-14 w-14 items-center justify-center rounded-2xl border-2 border-[#FFFDF8] bg-[#FFFDF8]/92 shadow-md"
                >
                  <TokenIllustration iconKey={propIcon} size={44} />
                </div>
              ))
            )}
          </div>

          {/* Co-Star Actor (enters from right wing in Act 2+ or when cheering!) */}
          {showCoStar && scenario.co_star_icon && (
            <div className="animate-pop flex flex-col items-end gap-1.5">
              {coStarLineEn && (
                <span className="max-w-[180px] rounded-2xl border border-[#2B241E]/25 bg-[#FEF6E0] px-3 py-1 text-center text-xs font-extrabold text-[#2B241E] shadow-xs">
                  {scenario.co_star_name_zh}：“{coStarLineEn}”
                </span>
              )}
              <div className={coStarLineEn ? "animate-actor-bob" : "animate-float-slow"}>
                <TokenIllustration iconKey={scenario.co_star_icon} size={82} />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
