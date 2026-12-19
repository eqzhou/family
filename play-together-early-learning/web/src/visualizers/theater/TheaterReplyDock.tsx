import { Loader2, Mic, Sparkles, Square, Volume2 } from "lucide-react";
import type { ReactElement } from "react";
import { playTapPop } from "../../speech/soundEffects";
import type { RoleplayQuickReply, RoleplayScenario, RoleplayTurnResponse } from "../../types/api";
import { TokenIllustration } from "../SvgIcons";

export interface TheaterExchangeEntry {
  actNumber: number;
  childText: string;
  aiReply: RoleplayTurnResponse;
  childAudioUrl?: string;
}

interface Props {
  scenario: RoleplayScenario;
  actNumber: number;
  roleSwap?: boolean;
  stageClosing?: boolean;
  latestExchange: TheaterExchangeEntry | null;
  quickReplies: RoleplayQuickReply[];
  canMic: boolean;
  recording: boolean;
  recastRecording?: boolean;
  recastMessage?: string;
  thinking: boolean;
  actionError: string;
  onVoiceSpeak: () => void;
  onPreviewQuickReply: (qr: RoleplayQuickReply) => void;
  onPickQuickReply: (qr: RoleplayQuickReply) => void;
  onSpeakRecast: (text: string) => void;
  onRecastRepeat?: (text: string) => void;
  onEnterCurtainCall?: () => void;
}

export function TheaterReplyDock({
  latestExchange,
  quickReplies,
  canMic,
  recording,
  recastRecording = false,
  recastMessage = "",
  thinking,
  actionError,
  actNumber,
  roleSwap = false,
  stageClosing = false,
  onVoiceSpeak,
  onPreviewQuickReply,
  onPickQuickReply,
  onSpeakRecast,
  onRecastRepeat,
  onEnterCurtainCall,
}: Props): ReactElement {
  return (
    <>
      {latestExchange && (
        <div className="animate-pop flex flex-col gap-2 rounded-2xl border-2 border-[#388660]/45 bg-[#EBF7F0] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#225C3E]">
              <Sparkles className="h-4 w-4" /> 刚才演出：“{latestExchange.childText}”
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => onSpeakRecast(latestExchange.aiReply.recast_sentence_en)}
                className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-xs font-extrabold text-[#388660]"
              >
                <Volume2 className="h-3.5 w-3.5" /> 听完整好句
              </button>
              {canMic && onRecastRepeat && (
                <button
                  type="button"
                  disabled={recastRecording}
                  onClick={() => onRecastRepeat(latestExchange.aiReply.recast_sentence_en)}
                  className={`inline-flex items-center gap-1 rounded-full border border-[#D89216] px-3 py-1 text-xs font-extrabold ${
                    recastRecording ? "animate-pulse bg-[#D96B43] text-white" : "bg-[#FEF6E0] text-[#7D520A]"
                  }`}
                >
                  <Mic className="h-3.5 w-3.5" />
                  {recastRecording ? "金话筒收音中…" : "金话筒跟读挑战"}
                </button>
              )}
            </div>
          </div>
          <p className="text-base font-extrabold text-[#2B241E] sm:text-lg">
            {latestExchange.aiReply.reply_en}
          </p>
          <p className="text-xs font-bold text-[#388660]">
            温柔扩句示范：{latestExchange.aiReply.recast_sentence_en} ·{" "}
            {latestExchange.aiReply.praise_zh}
          </p>
          {recastMessage && (
            <p role="status" className="rounded-xl bg-white/90 px-3 py-1.5 text-xs font-extrabold text-[#7D520A]">
              {recastMessage}
            </p>
          )}
        </div>
      )}

      {actionError && (
        <p className="rounded-2xl bg-[#FFF5EE] px-4 py-2.5 text-center text-sm font-bold text-[#D96B43]">
          {actionError}
        </p>
      )}

      {stageClosing && onEnterCurtainCall ? (
        <section className="paper-card animate-pop flex flex-col items-center gap-3 rounded-3xl border-2 border-[#D89216]/50 bg-gradient-to-br from-[#FFF9EA] via-[#FFFDF8] to-[#EDF9F2] p-5 text-center sm:p-6">
          <p className="text-sm font-extrabold text-[#225C3E] sm:text-base">
            🎉 三幕演出圆满完成！听完小动物们的喝彩，就可以正式谢幕领勋章啦～
          </p>
          <button
            type="button"
            onClick={onEnterCurtainCall}
            className="tactile-btn inline-flex items-center gap-2 rounded-full border-[#2B241E] bg-[#D96B43] px-7 py-3.5 text-base font-extrabold text-white shadow-sm hover:bg-[#C65A33]"
          >
            <Sparkles className="h-5 w-5" /> 圆满谢幕 · 领取小演员勋章 →
          </button>
        </section>
      ) : (
        <section className="paper-card flex flex-col items-center gap-4 rounded-3xl p-5">
          {canMic && (
            <button
              type="button"
              disabled={thinking}
              onClick={onVoiceSpeak}
              className={`tactile-btn inline-flex items-center gap-2.5 rounded-full border-[#2B241E] px-7 py-3.5 text-base font-extrabold text-white shadow-sm disabled:opacity-55 ${
                recording ? "animate-pulse bg-[#D96B43]" : "bg-[#388660]"
              }`}
            >
              {thinking ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" /> 舞台伙伴正在开心接戏...
                </>
              ) : recording ? (
                <>
                  <Square className="h-4 w-4 fill-white" /> 再点一下结束录音（最长 6 秒）
                </>
              ) : (
                <>
                  <Mic className="h-5 w-5" />
                  {roleSwap ? "小店长点按开始说话" : "点一下开始讲英文台词"}
                </>
              )}
            </button>
          )}

          <p className="text-xs font-bold text-[#68594B]">
            右上角小喇叭可「先试听台词再开口」，点卡片主体就能推进剧情收集道具：
          </p>

          <div className="grid w-full grid-cols-2 gap-3 sm:grid-cols-4">
            {quickReplies.map((qr) => (
              <div
                key={`${actNumber}-${qr.id}`}
                className="relative flex flex-col rounded-3xl border-2 border-[#2B241E]/22 bg-[#FFFDF8] transition hover:-translate-y-1 hover:border-[#D96B43]/60 hover:bg-[#FFF9EB]"
              >
                <button
                  type="button"
                  aria-label={`试听台词：${qr.label_en}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    playTapPop();
                    onPreviewQuickReply(qr);
                  }}
                  className="absolute right-2 top-2 z-10 flex h-8 w-8 items-center justify-center rounded-full border border-[#2B241E]/25 bg-white text-[#2B241E] shadow-2xs hover:bg-[#F6D58E]"
                >
                  <Volume2 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  disabled={thinking || recording}
                  onClick={() => onPickQuickReply(qr)}
                  className="flex flex-1 flex-col items-center justify-between gap-2 p-3.5 pt-5 text-center disabled:opacity-50"
                >
                  <div className="flex h-16 items-center justify-center">
                    <TokenIllustration iconKey={qr.icon_key} size={58} tintHex={qr.color_hex} />
                  </div>
                  <span className="flex min-h-[2.25rem] items-center text-xs font-extrabold leading-snug text-[#2B241E] sm:text-sm">
                    {qr.label_en}
                  </span>
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
