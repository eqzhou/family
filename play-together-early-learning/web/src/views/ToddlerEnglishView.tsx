import { ArrowLeft, Music, Sparkles, Square, Star, Volume2 } from "lucide-react";
import { type ReactElement, useEffect, useRef, useState } from "react";
import {
  buildListenRound,
  type ListenRound,
  type PictureItem,
  RHYTHM_CHANTS,
  type RhythmChant,
} from "../data/toddlerEnglishData";
import { apiClient } from "../services/apiClient";
import { formatLocalDateKey } from "../services/resumeUi";
import { useChildStars } from "../services/useChildStars";
import { useStudioResumeTab } from "../services/useStudioResumeTab";
import { speakSequence, speakText, stopSpeaking } from "../speech/speechBridge";
import { playGentleNudge, playSuccessChime, playTapPop } from "../speech/soundEffects";
import type { ChildProfile, ChildStarSummary, ResumeCursor } from "../types/api";
import { CelebrationBurst } from "../visualizers/CelebrationBurst";
import { TokenIllustration } from "../visualizers/SvgIcons";

interface Props {
  child: ChildProfile;
  initialCursor?: ResumeCursor;
  starSummary?: ChildStarSummary | null;
  onBack: () => void;
}

export function ToddlerEnglishView({
  child,
  initialCursor,
  starSummary,
  onBack,
}: Props): ReactElement {
  const [tab, setTab] = useStudioResumeTab<"listen" | "chants">({
    childId: child.id,
    studio: "toddler_english",
    titleZh: "宝宝磨耳朵",
    validTabs: ["listen", "chants"] as const,
    defaultTab: "listen",
    initialCursor,
    formatSubtitle: (next) => (next === "chants" ? "正在听：6 首拍手英语歌谣" : "正在玩：听音找图"),
  });
  const [round, setRound] = useState<ListenRound>(() => buildListenRound());
  const [solved, setSolved] = useState(false);
  const [missed, setMissed] = useState<string[]>([]);
  const [firstTryStreak, setFirstTryStreak] = useState(0);
  const [audioHint, setAudioHint] = useState("");
  const playback = useRef(0);
  const [activeChantId, setActiveChantId] = useState<string | null>(null);
  const starState = useChildStars(child.id, starSummary);

  const playCue = () => {
    const token = ++playback.current;
    setAudioHint("");
    void speakSequence([{ text: round.target.cueEn, lang: "en-US" }]).then((ok) => {
      if (!ok && token === playback.current) setAudioHint(`找一找「${round.target.nameZh}」，也可以再点喇叭。`);
    });
  };

  useEffect(() => {
    setActiveChantId(null);
    setAudioHint("");
    if (tab === "listen") playCue();
    return () => {
      playback.current += 1;
      stopSpeaking();
    };
  }, [tab, round]);

  const startNextListen = () => {
    setRound(buildListenRound(round.target.id, firstTryStreak));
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
      setAudioHint(`找到${pic.nameZh}啦！`);
      setFirstTryStreak((streak) => missed.length ? 0 : streak + 1);
      starState.recordClientStar("toddler_english", `宝宝磨耳朵·找到 ${pic.word}`);
      void speakText(`Yay! ${pic.word}! Great job!`, "en-US");
      apiClient.recordEnglishLabPracticeSafe(child.id, {
        skillId: "toddler_en_listen",
        correct: true,
        attemptNumber: nextAttempt,
        detailNote: pic.word,
      });
    } else {
      playGentleNudge();
      setMissed((ids) => [...ids, pic.id]);
      const hint = `这是${pic.nameZh}。找找${round.target.nameZh}吧！`;
      setAudioHint(hint);
      void speakSequence([
        { text: hint, lang: "zh-CN" },
        { text: round.target.word, lang: "en-US" },
      ]);
      apiClient.recordEnglishLabPracticeSafe(child.id, {
        skillId: "toddler_en_listen",
        correct: false,
        attemptNumber: nextAttempt,
        detailNote: `miss:${round.target.word}_picked_${pic.word}`,
      });
    }
  };

  const handlePlayChant = (ch: RhythmChant) => {
    playTapPop();
    const token = ++playback.current;
    stopSpeaking();
    setAudioHint("");
    if (activeChantId === ch.id) {
      setActiveChantId(null);
      return;
    }
    setActiveChantId(ch.id);
    void speakText(ch.chantEn, "en-US", { style: "theater_lively" }).then((completed) => {
      if (playback.current !== token) return;
      setActiveChantId(null);
      if (!completed) {
        setAudioHint("歌谣没播完，点一下可以再听。");
        return;
      }
      // Record listening separately from assessed language practice.
      starState.recordClientStar(
        "toddler_english", `宝宝磨耳朵·听歌谣 ${ch.titleZh}`, 1,
        `chant:${ch.id}:${formatLocalDateKey()}`,
      );
    });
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
            tab === "listen"
              ? "border-[#2B241E] bg-[#F6D58E] shadow-sm"
              : "border-[#2B241E]/18 bg-[#FFFDF8]"
          }`}
        >
          <TokenIllustration iconKey="duck" size={32} />
          <span className="truncate">听音找图</span>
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
            tab === "chants"
              ? "border-[#2B241E] bg-[#F6D58E] shadow-sm"
              : "border-[#2B241E]/18 bg-[#FFFDF8]"
          }`}
        >
          <Music className="h-5 w-5 shrink-0 text-[#D96B43]" />
          <span className="truncate">拍手歌谣</span>
        </button>
      </nav>

      {starState.cappedNote && <p role="status" className="text-center">{starState.cappedNote}</p>}
      {tab === "chants" && audioHint && <p role="status" className="text-center">{audioHint}</p>}
      {tab === "listen" ? (
        <section className="paper-card flex flex-1 flex-col items-center justify-center gap-4 rounded-3xl p-3 sm:p-6">
          <button
            type="button"
            onClick={playCue}
            className="inline-flex items-center gap-3 rounded-full border-2 border-[#2B241E] bg-[#F6D58E] px-7 py-4 text-lg font-extrabold text-[#2B241E] shadow-sm transition hover:scale-105 active:scale-95"
          >
            <Volume2 className="h-7 w-7" /> 听一听，找一找
          </button>

          <p role="status" className="min-h-7 text-center font-bold text-[#225C3E]">{audioHint}</p>
          <div className={`grid w-full max-w-xl gap-2 sm:gap-4 ${round.choices.length === 2 ? "grid-cols-2" : "grid-cols-3"}`}>
            {round.choices.map((pic) => {
              const isRight = solved && pic.id === round.target.id;
              const isWrong = missed.includes(pic.id);
              return (
                <button
                  key={pic.id}
                  type="button"
                  aria-label={pic.nameZh}
                  disabled={solved || isWrong}
                  onClick={() => handleTapPicture(pic)}
                  className={`flex h-36 min-w-0 flex-col items-center justify-center gap-2 rounded-3xl border-2 p-2 sm:h-48 [&>img]:max-w-full transition active:scale-95 ${
                    isRight
                      ? "scale-105 border-[#388660] bg-[#EBF7F0] ring-4 ring-[#388660]/25"
                      : isWrong
                        ? "border-[#D6C9B5] bg-[#FAF6EE] opacity-45"
                        : "border-[#2B241E] bg-[#FAF6EE] hover:-translate-y-1 hover:bg-[#FFF9EB]"
                  }`}
                >
                  <TokenIllustration iconKey={pic.iconKey} size={118} />
                </button>
              );
            })}
          </div>

          {solved && (
            <button
              type="button"
              onClick={() => {
                playTapPop();
                startNextListen();
              }}
              className="animate-pop inline-flex items-center gap-2 rounded-full border-2 border-[#2B241E] bg-[#D96B43] px-9 py-4 text-lg font-extrabold text-white shadow-sm active:scale-95"
            >
              <Sparkles className="h-5 w-5" /> 找下一个好朋友 →
            </button>
          )}
        </section>
      ) : (
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {RHYTHM_CHANTS.map((ch) => {
            const active = activeChantId === ch.id;
            return (
              <button
                key={ch.id}
                type="button"
                aria-pressed={active}
                onClick={() => handlePlayChant(ch)}
                style={{ backgroundColor: ch.bg }}
                className={`flex flex-col items-start gap-3 rounded-3xl border-2 p-5 text-left transition active:scale-[0.98] ${
                  active
                    ? "scale-[1.01] border-[#388660] ring-4 ring-[#388660]/20"
                    : "border-[#2B241E] hover:-translate-y-1"
                }`}
              >
                <div className="flex w-full items-center justify-between">
                  <div className="flex items-center gap-3">
                    <TokenIllustration iconKey={ch.iconKey} size={62} />
                    <h2 className="text-xl font-extrabold text-[#2B241E]">{ch.titleZh}</h2>
                  </div>
                  <span className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-[#2B241E] bg-[#F6D58E]">
                    {active ? <Square className="size-5" aria-label="停止" /> : <Volume2 className="size-5" />}
                  </span>
                </div>
                <p className="text-base font-extrabold leading-relaxed text-[#2B241E]">
                  “{ch.chantEn}”
                </p>
                <p className="rounded-xl bg-white/80 px-3 py-1.5 text-xs font-bold text-[#68594B]">
                  亲子动作：{ch.actionTipZh}
                </p>
              </button>
            );
          })}
        </section>
      )}
    </div>
  );
}
