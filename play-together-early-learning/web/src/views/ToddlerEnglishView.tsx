import { ArrowLeft, Music, Star } from "lucide-react";
import { type ReactElement, useEffect, useRef, useState } from "react";
import {
  buildListenRound,
  type ListenRound,
  type PictureItem,
  TODDLER_SCENE_PACKS,
  type ToddlerPackId,
} from "../data/toddlerEnglishData";
import { apiClient } from "../services/apiClient";
import { useChildStars } from "../services/useChildStars";
import { useStudioResumeTab } from "../services/useStudioResumeTab";
import { canUseMicrophone, recordAndTranscribe, speakSequence, speakText, stopSpeaking } from "../speech/speechBridge";
import { playFanfare, playGentleNudge, playSuccessChime, playTapPop } from "../speech/soundEffects";
import type { ChildProfile, ChildStarSummary, ResumeCursor } from "../types/api";
import { CelebrationBurst } from "../visualizers/CelebrationBurst";
import { TokenIllustration } from "../visualizers/SvgIcons";
import { ToddlerChantPlayer } from "../visualizers/english/ToddlerChantPlayer";
import { ToddlerListenCard } from "../visualizers/english/ToddlerListenCard";

interface Props {
  child: ChildProfile;
  initialCursor?: ResumeCursor;
  starSummary?: ChildStarSummary | null;
  onBack: () => void;
}

const MINI_ROUND_SIZE = 5;

export function ToddlerEnglishView({ child, initialCursor, starSummary, onBack }: Props): ReactElement {
  const [tab, setTab] = useStudioResumeTab<"listen" | "chants">({
    childId: child.id,
    studio: "toddler_english",
    titleZh: "宝宝磨耳朵",
    validTabs: ["listen", "chants"] as const,
    defaultTab: "listen",
    initialCursor,
    formatSubtitle: (next) => (next === "chants" ? "正在听：6 首拍手英语歌谣" : "正在玩：场景听音找图"),
  });
  const [packId, setPackId] = useState<ToddlerPackId | "all">("animals");
  const [round, setRound] = useState<ListenRound>(() => buildListenRound(undefined, 0, "animals"));
  const [roundStep, setRoundStep] = useState(0);
  const [roundComplete, setRoundComplete] = useState(false);
  const [solved, setSolved] = useState(false);
  const [missed, setMissed] = useState<string[]>([]);
  const [firstTryStreak, setFirstTryStreak] = useState(0);
  const [audioHint, setAudioHint] = useState("");
  const [imitated, setImitated] = useState(false);
  const [recordingImitate, setRecordingImitate] = useState(false);
  const playback = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const starState = useChildStars(child.id, starSummary);

  const playCue = (targetItem: PictureItem = round.target) => {
    const token = ++playback.current;
    setAudioHint("");
    void speakSequence([{ text: targetItem.cueEn, lang: "en-US" }]).then((ok) => {
      if (!ok && token === playback.current) setAudioHint("再点一次大喇叭听听看吧！");
    });
  };

  useEffect(() => {
    setAudioHint("");
    if (tab === "listen" && !roundComplete) playCue(round.target);
    return () => {
      playback.current += 1;
      abortRef.current?.abort();
      stopSpeaking();
    };
  }, [tab, round, roundComplete]);

  const switchPack = (nextPack: ToddlerPackId | "all") => {
    playTapPop();
    abortRef.current?.abort();
    setPackId(nextPack);
    setRoundStep(0);
    setRoundComplete(false);
    setSolved(false);
    setMissed([]);
    setImitated(false);
    setRound(buildListenRound(undefined, firstTryStreak, nextPack));
  };

  const startNextListen = () => {
    abortRef.current?.abort();
    setImitated(false);
    if (roundStep + 1 >= MINI_ROUND_SIZE) {
      playFanfare();
      setRoundComplete(true);
      starState.recordClientStar("toddler_english", `宝宝磨耳朵·完成 ${MINI_ROUND_SIZE} 题小回合`, 1);
      return;
    }
    setRoundStep((n) => n + 1);
    setRound(buildListenRound(round.target.id, firstTryStreak, packId));
    setSolved(false);
    setMissed([]);
  };

  const handleTapPicture = (pic: PictureItem) => {
    if (solved || missed.includes(pic.id)) return;
    playback.current += 1;
    const nextAttempt = missed.length + 1;
    if (pic.id === round.target.id) {
      playSuccessChime();
      setSolved(true);
      setAudioHint(`Yay! ${pic.word}!`);
      setFirstTryStreak((s) => (missed.length ? 0 : s + 1));
      starState.recordClientStar("toddler_english", `宝宝磨耳朵·找到 ${pic.word}`);
      void speakText(`Yay! ${pic.word}! Great job!`, "en-US");
      // Link back into shared word wall listen exposure + lab mastery!
      void apiClient.practiceVocabWord(child.id, pic.wordId).catch(() => undefined);
      apiClient.recordEnglishLabPracticeSafe(child.id, {
        skillId: "toddler_en_listen",
        correct: true,
        attemptNumber: nextAttempt,
        detailNote: pic.word,
      });
    } else {
      playGentleNudge();
      setMissed((ids) => [...ids, pic.id]);
      // Zero Chinese direct translation spoiler on wrong tap — pure English cue + visual bounce hint!
      setAudioHint(round.target.gentleRetryEn);
      void speakSequence([
        { text: `Oops! That's ${pic.word}.`, lang: "en-US" },
        { text: round.target.gentleRetryEn, lang: "en-US" },
      ]);
      apiClient.recordEnglishLabPracticeSafe(child.id, {
        skillId: "toddler_en_listen",
        correct: false,
        attemptNumber: nextAttempt,
        detailNote: `miss:${round.target.word}_picked_${pic.word}`,
      });
    }
  };

  const handleImitate = async () => {
    if (imitated || recordingImitate) return;
    if (!canUseMicrophone()) {
      playSuccessChime();
      setImitated(true);
      void speakText(`So cute! ${round.target.imitateEn}`, "en-US");
      return;
    }
    const controller = new AbortController();
    abortRef.current = controller;
    setRecordingImitate(true);
    try {
      await recordAndTranscribe(1800, { language: "en", signal: controller.signal });
      if (controller.signal.aborted) return;
      playSuccessChime();
      setImitated(true);
      void speakText(`Hooray! ${round.target.imitateEn}`, "en-US");
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setRecordingImitate(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-screen max-w-4xl flex-col gap-5 px-4 pb-10 pt-3 sm:px-8 sm:pt-5">
      <CelebrationBurst burstKey={starState.burstKey} />
      <header className="sticky top-2 z-20 flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[#2B241E]/12 bg-[#FAF5EB]/90 px-3.5 py-2.5 shadow-[0_6px_20px_-8px_rgba(74,52,30,0.14)] backdrop-blur-md">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              playTapPop();
              stopSpeaking();
              onBack();
            }}
            className="tactile-btn inline-flex items-center gap-1.5 rounded-xl border-[#2B241E]/22 bg-[#FFFDF8] px-3.5 py-1.5 text-sm font-extrabold text-[#2B241E] hover:bg-[#F3EAD8]"
          >
            <ArrowLeft className="h-4 w-4" /> 工坊
          </button>
          <span className="hidden text-base font-extrabold text-[#2B241E] sm:inline">
            {child.display_name} · 宝宝英语磨耳朵
          </span>
        </div>
        <div
          key={`star-${starState.burstKey}`}
          className={`inline-flex items-center gap-1.5 rounded-full border-2 border-[#D89216]/45 bg-[#FEF6E0] px-4 py-1.5 text-sm font-extrabold text-[#7D520A] ${
            starState.burstKey > 0 ? "animate-star-bump" : ""
          }`}
        >
          <Star className="h-4 w-4 fill-[#D89216] text-[#D89216]" />
          星罐 {starState.availableStars}
          {starState.sessionStars > 0 ? `（本次 +${starState.sessionStars}）` : ""}
        </div>
      </header>

      <nav className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => {
            playTapPop();
            if (tab !== "listen") {
              stopSpeaking();
              setTab("listen");
            }
          }}
          className={`tactile-btn flex items-center justify-center gap-2 rounded-2xl px-2.5 py-3 text-sm font-extrabold sm:px-4 sm:text-base ${
            tab === "listen" ? "border-[#2B241E] bg-[#F6D58E] shadow-sm" : "border-[#2B241E]/18 bg-[#FFFDF8]"
          }`}
        >
          <TokenIllustration iconKey="duck" size={32} />
          <span className="truncate">场景听音找图</span>
        </button>
        <button
          type="button"
          onClick={() => {
            playTapPop();
            if (tab !== "chants") {
              stopSpeaking();
              setTab("chants");
            }
          }}
          className={`tactile-btn flex items-center justify-center gap-2 rounded-2xl px-2.5 py-3 text-sm font-extrabold sm:px-4 sm:text-base ${
            tab === "chants" ? "border-[#2B241E] bg-[#F6D58E] shadow-sm" : "border-[#2B241E]/18 bg-[#FFFDF8]"
          }`}
        >
          <Music className="h-5 w-5 shrink-0 text-[#D96B43]" />
          <span className="truncate">拍手歌谣连播</span>
        </button>
      </nav>

      {starState.cappedNote && <p role="status" className="text-center text-xs font-bold">{starState.cappedNote}</p>}

      {tab === "listen" ? (
        <>
          <div className="flex flex-wrap items-center justify-center gap-2">
            {TODDLER_SCENE_PACKS.map((pk) => (
              <button
                key={pk.id}
                type="button"
                aria-pressed={packId === pk.id}
                onClick={() => switchPack(pk.id)}
                className={`inline-flex items-center gap-1.5 rounded-full border-2 border-[#2B241E] px-3.5 py-1.5 text-xs font-extrabold sm:text-sm ${
                  packId === pk.id ? "bg-[#F6D58E] text-[#2B241E]" : "bg-[#FFFDF8] text-[#68594B]"
                }`}
              >
                <span aria-hidden="true">{pk.badgeEmoji}</span>
                {pk.labelZh}
              </button>
            ))}
            <button
              type="button"
              aria-pressed={packId === "all"}
              onClick={() => switchPack("all")}
              className={`rounded-full border-2 border-[#2B241E] px-3.5 py-1.5 text-xs font-extrabold sm:text-sm ${
                packId === "all" ? "bg-[#D8E9FA] text-[#1D4E7A]" : "bg-[#FFFDF8] text-[#68594B]"
              }`}
            >
              全部混搭
            </button>
          </div>

          {roundComplete ? (
            <section className="paper-card animate-pop flex flex-col items-center gap-4 rounded-3xl p-8 text-center">
              <TokenIllustration iconKey="trophy_crown" size={110} />
              <h2 className="text-2xl font-extrabold text-[#2B241E]">
                太棒啦！完成 5 题小耳朵冒险！
              </h2>
              <p className="text-sm font-bold text-[#68594B]">
                本轮听到的单词已悄悄同步到有声单词墙啦，换个场景继续玩吧！
              </p>
              <button
                type="button"
                onClick={() => switchPack(packId)}
                className="tactile-btn rounded-full border-2 border-[#2B241E] bg-[#388660] px-8 py-3 text-base font-extrabold text-white"
              >
                再玩 5 题新回合 →
              </button>
            </section>
          ) : (
            <ToddlerListenCard
              round={round}
              roundStep={roundStep}
              roundSize={MINI_ROUND_SIZE}
              solved={solved}
              missed={missed}
              audioHint={audioHint}
              imitated={imitated}
              recordingImitate={recordingImitate}
              onReplayCue={() => playCue(round.target)}
              onTapPicture={handleTapPicture}
              onImitate={() => void handleImitate()}
              onNext={() => {
                playTapPop();
                startNextListen();
              }}
            />
          )}
        </>
      ) : (
        <ToddlerChantPlayer
          childId={child.id}
          onStarChant={(ch, key) =>
            starState.recordClientStar("toddler_english", `宝宝磨耳朵·听歌谣 ${ch.titleZh}`, 1, key)
          }
        />
      )}
    </div>
  );
}
