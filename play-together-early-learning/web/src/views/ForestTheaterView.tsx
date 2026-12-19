import { ArrowLeft, Star, Theater } from "lucide-react";
import { type ReactElement, useState } from "react";
import { useForestTheater } from "../services/useForestTheater";
import { canUseMicrophone, speakText, stopSpeaking } from "../speech/speechBridge";
import { playTapPop } from "../speech/soundEffects";
import type {
  ChildProfile,
  ChildStarSummary,
  HostEmotion,
  ResumeCursor,
  RoleplayQuickReply,
  TheaterAct,
} from "../types/api";
import { CelebrationBurst } from "../visualizers/CelebrationBurst";
import { InlineRetryCard } from "../visualizers/InlineRetryCard";
import { TheaterCollectionDrawer } from "../visualizers/theater/TheaterCollectionDrawer";
import { TheaterCurtainCall } from "../visualizers/theater/TheaterCurtainCall";
import { TheaterCustomModal } from "../visualizers/theater/TheaterCustomModal";
import { TheaterPlaybillLobby } from "../visualizers/theater/TheaterPlaybillLobby";
import { TheaterReplyDock } from "../visualizers/theater/TheaterReplyDock";
import { TheaterStageCanvas } from "../visualizers/theater/TheaterStageCanvas";

interface Props {
  child: ChildProfile;
  initialCursor?: ResumeCursor;
  starSummary?: ChildStarSummary | null;
  onBack: () => void;
}

export function ForestTheaterView({
  child,
  initialCursor,
  starSummary,
  onBack,
}: Props): ReactElement {
  const t = useForestTheater(child, initialCursor, starSummary);
  const [showCollection, setShowCollection] = useState(false);
  const [showCustomModal, setShowCustomModal] = useState(false);
  const { activeScene } = t;

  const activeAct: TheaterAct | null = activeScene
    ? (activeScene.acts[Math.min(t.actNumber - 1, Math.max(0, activeScene.acts.length - 1))] ?? {
        act_number: 1,
        act_title_zh: activeScene.title_zh,
        stage_cue_zh: "大幕缓缓拉开，故事开始啦！",
        prompt_en: activeScene.opening_line_en,
        parent_hint_zh: activeScene.parent_hint_zh,
        quick_replies: activeScene.quick_replies,
      })
    : null;

  const latestExchange = t.history[t.history.length - 1] ?? null;
  const activePromptEn = t.promptOverride
    ? t.promptOverride
    : latestExchange
      ? latestExchange.aiReply.next_prompt_en || activeAct?.prompt_en || ""
      : (activeAct?.prompt_en ?? "");
  const hostEmotion: HostEmotion = latestExchange?.aiReply.host_emotion ?? "happy";
  const stageActionZh = latestExchange?.aiReply.stage_action_zh ?? "";
  const coStarLineEn = latestExchange?.aiReply.co_star_line_en ?? "";

  const activeQuickReplies: RoleplayQuickReply[] = activeScene
    ? t.encoreMode
      ? activeScene.acts.flatMap((a) => a.quick_replies).slice(0, 8)
      : t.dynamicReplies.length > 0
        ? t.dynamicReplies
        : (activeAct?.quick_replies ?? activeScene.quick_replies)
    : [];

  return (
    <div className="mx-auto flex min-h-screen max-w-4xl flex-col gap-5 px-4 pb-10 pt-3 sm:px-8 sm:pt-5">
      <CelebrationBurst burstKey={t.burstKey} />
      <header className="sticky top-2 z-30 flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[#2B241E]/12 bg-[#FAF5EB]/92 px-3.5 py-2.5 shadow-[0_6px_20px_-8px_rgba(74,52,30,0.14)] backdrop-blur-md">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (t.phase !== "lobby") t.backToLobby();
              else {
                playTapPop();
                stopSpeaking();
                onBack();
              }
            }}
            className="tactile-btn inline-flex items-center gap-1.5 rounded-xl border-[#2B241E]/22 bg-[#FFFDF8] px-3.5 py-1.5 text-sm font-extrabold text-[#2B241E] hover:bg-[#F3EAD8]"
          >
            <ArrowLeft className="h-4 w-4" />
            {t.phase === "lobby" ? "工坊" : "剧目大厅"}
          </button>
          <span className="hidden items-center gap-1.5 text-base font-extrabold text-[#2B241E] sm:inline-flex">
            <Theater className="h-4 w-4 text-[#8F2525]" />
            {child.display_name} · {activeScene && t.phase !== "lobby" ? activeScene.title_zh : "AI 森林童话剧场"}
          </span>
        </div>

        <div
          key={`star-${t.burstKey}`}
          className={`inline-flex items-center gap-1.5 rounded-full border-2 border-[#D89216]/45 bg-[#FEF6E0] px-4 py-1.5 text-sm font-extrabold text-[#7D520A] ${
            t.burstKey > 0 ? "animate-star-bump" : ""
          }`}
        >
          <Star className="h-4 w-4 fill-[#D89216] text-[#D89216]" />
          星罐 {t.totalStars}
          {t.stars > 0 ? `（本次 +${t.stars}）` : ""}
        </div>
      </header>

      {t.loadError ? (
        <InlineRetryCard message={t.loadError} onRetry={t.retryLoad} retryLabel="重新打开森林剧场" />
      ) : t.scenarios.length === 0 ? (
        <p className="py-12 text-center font-bold text-[#68594B]">正在点亮森林剧场小串灯...</p>
      ) : t.phase === "lobby" || !activeScene || !activeAct ? (
        <>
          {t.actionError && (
            <div role="alert" className="rounded-2xl border-2 border-[#D96B43] bg-[#FFF5EE] px-4 py-2.5 text-sm font-bold text-[#B84A24]">
              {t.actionError}
            </div>
          )}
          {t.resumableShow && (
            <button
              type="button"
              onClick={t.resumeSavedShow}
              className="paper-card flex w-full items-center justify-between gap-3 rounded-2xl border-2 border-[#388660]/40 bg-[#EDF9F2] px-4 py-3 text-left transition hover:bg-[#DDF2E5]"
            >
              <div>
                <p className="text-xs font-extrabold text-[#225C3E]">上次舞台剧还没谢幕</p>
                <p className="text-sm font-extrabold text-[#2B241E]">
                  继续演《{t.resumableShow.scenario.title_zh}》· 第 {t.resumableShow.actNumber} 幕
                </p>
              </div>
              <span className="shrink-0 rounded-full bg-[#388660] px-4 py-1.5 text-xs font-extrabold text-white">
                马上登台 →
              </span>
            </button>
          )}
          <TheaterPlaybillLobby
            scenarios={t.scenarios}
            completedShowIds={t.completedShowIds}
            badgeCount={t.collection.unlocked_badges.length}
            roleSwapMode={t.roleSwapMode}
            onToggleRoleSwap={t.setRoleSwapMode}
            onOpenCustomModal={() => setShowCustomModal(true)}
            onOpenCollection={() => setShowCollection(true)}
            onSelectShow={t.openShow}
          />
        </>
      ) : t.phase === "finale" ? (
        <TheaterCurtainCall
          scenario={activeScene}
          collectedProps={t.collectedProps}
          replayLines={t.replayLines}
          replaying={t.replaying}
          onReplayWholePlay={() => void t.handleReplayWholePlay()}
          onStartEncore={t.startEncore}
          onReplaySameShow={() => t.openShow(activeScene)}
          onBackToLobby={t.backToLobby}
        />
      ) : (
        <div className="flex flex-col gap-5">
          <TheaterStageCanvas
            scenario={activeScene}
            activeAct={activeAct}
            actNumber={t.actNumber}
            encoreMode={t.encoreMode}
            curtainKey={t.curtainKey}
            speaking={t.isSpeaking}
            hostEmotion={hostEmotion}
            activePromptEn={activePromptEn}
            stageActionZh={stageActionZh}
            coStarLineEn={coStarLineEn}
            collectedProps={t.collectedProps}
            showParentHint={t.showParentHint}
            onReplayPrompt={() =>
              void speakText(activePromptEn, "en-US", {
                voice: activeScene.host_voice,
                style: activeScene.tts_style,
              })
            }
            onSpeakCue={() =>
              void speakText(stageActionZh || activeAct.stage_cue_zh, "zh-CN", { style: "story_zh" })
            }
            onSpeakWord={(w) =>
              void speakText(w, "en-US", {
                voice: activeScene.host_voice,
                style: activeScene.tts_style,
              })
            }
            onToggleParentHint={t.toggleParentHint}
          />

          <TheaterReplyDock
            scenario={activeScene}
            actNumber={t.actNumber}
            roleSwap={t.roleSwapMode}
            stageClosing={t.stageClosing}
            latestExchange={latestExchange}
            quickReplies={activeQuickReplies}
            canMic={canUseMicrophone()}
            recording={t.recording}
            recastRecording={t.recastRecording}
            recastMessage={t.recastMessage}
            thinking={t.thinking}
            actionError={t.actionError}
            onVoiceSpeak={() => void t.handleVoiceSpeak()}
            onPreviewQuickReply={(qr) =>
              void speakText(qr.label_en, "en-US", { voice: "coral", style: "kid_cheerful" })
            }
            onPickQuickReply={(qr) => {
              playTapPop();
              void t.sendUtterance(qr.label_en, activeScene, qr.prop_icon || qr.icon_key);
            }}
            onSpeakRecast={(text) =>
              void speakText(text, "en-US", { voice: "coral", style: "kid_cheerful" })
            }
            onRecastRepeat={t.runRecastRepeat}
            onEnterCurtainCall={t.enterCurtainCall}
          />
        </div>
      )}

      {showCollection && (
        <TheaterCollectionDrawer
          collection={t.collection}
          onClose={() => setShowCollection(false)}
        />
      )}
      {showCustomModal && (
        <TheaterCustomModal
          creating={t.creatingCustom}
          onClose={() => setShowCustomModal(false)}
          onCreate={async (req) => {
            const ok = await t.createAndOpenCustomShow(req);
            if (ok) setShowCustomModal(false);
          }}
        />
      )}
    </div>
  );
}
