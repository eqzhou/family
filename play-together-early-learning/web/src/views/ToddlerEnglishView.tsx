import { ArrowLeft, Music, Sparkles, Star, Volume2 } from "lucide-react";
import { type ReactElement, useEffect, useRef, useState } from "react";
import {
  buildListenRound,
  type ListenRound,
  type PictureItem,
  RHYTHM_CHANTS,
  type RhythmChant,
} from "../data/toddlerEnglishData";
import { apiClient } from "../services/apiClient";
import { readCursorString } from "../services/resumeUi";
import { useChildStars } from "../services/useChildStars";
import { speakText, stopSpeaking } from "../speech/speechBridge";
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
  const [tab, setTab] = useState<"listen" | "chants">(() =>
    readCursorString(initialCursor, "tab") === "chants" ? "chants" : "listen",
  );
  const [round, setRound] = useState<ListenRound>(() => buildListenRound());
  const [solved, setSolved] = useState(false);
  const [attempts, setAttempts] = useState(0);
  const [wrongId, setWrongId] = useState<string | null>(null);
  const [shakeSeq, setShakeSeq] = useState(0);
  const [activeChantId, setActiveChantId] = useState<string | null>(null);
  const starState = useChildStars(child.id, starSummary);
  const mountedRef = useRef(true);
  const scoredChantsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    apiClient.upsertChildResumeSafe(child.id, "toddler_english", {
      titleZh: "宝宝磨耳朵",
      subtitleZh: tab === "chants" ? "正在听：6 首拍手英语歌谣" : "正在玩：纯图听音寻宝",
      cursor: { tab },
    });
  }, [child.id, tab]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      stopSpeaking();
    };
  }, []);

  useEffect(() => {
    if (tab === "listen") {
      setActiveChantId(null);
      void speakText(round.target.cueEn, "en-US");
    }
  }, [tab, round]);

  const startNextListen = () => {
    const next = buildListenRound(round.target.id);
    setRound(next);
    setSolved(false);
    setAttempts(0);
    setWrongId(null);
  };

  const handleTapPicture = (pic: PictureItem) => {
    if (solved) return;
    const nextAttempt = attempts + 1;
    setAttempts(nextAttempt);
    if (pic.id === round.target.id) {
      playSuccessChime();
      setSolved(true);
      setWrongId(null);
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
      setWrongId(pic.id);
      setShakeSeq((n) => n + 1);
      void speakText(`That is ${pic.word}! ${round.target.cueEn}`, "en-US");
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
    setActiveChantId(ch.id);
    if (!scoredChantsRef.current.has(ch.id)) {
      scoredChantsRef.current.add(ch.id);
      const todayKey = new Date().toISOString().slice(0, 10);
      starState.recordClientStar(
        "toddler_english",
        `宝宝磨耳朵·听歌谣 ${ch.titleZh}`,
        1,
        `chant:${ch.id}:${todayKey}`,
      );
      apiClient.recordEnglishLabPracticeSafe(child.id, {
        skillId: "toddler_en_chant",
        correct: true,
        detailNote: ch.id,
      });
    }
    void speakText(ch.chantEn, "en-US", { style: "theater_lively" }).then((completed) => {
      if (completed && mountedRef.current) {
        setActiveChantId((curr) => (curr === ch.id ? null : curr));
      }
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
          <span className="truncate">纯图听音寻宝</span>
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
          <span className="truncate">韵律拍手歌谣（6 首）</span>
        </button>
      </nav>

      {tab === "listen" ? (
        <section className="paper-card flex flex-1 flex-col items-center justify-center gap-6 rounded-3xl p-6">
          <button
            type="button"
            onClick={() => void speakText(round.target.cueEn, "en-US")}
            className="inline-flex items-center gap-3 rounded-full border-2 border-[#2B241E] bg-[#F6D58E] px-7 py-4 text-lg font-extrabold text-[#2B241E] shadow-sm transition hover:scale-105 active:scale-95"
          >
            <Volume2 className="h-7 w-7" /> 点我听英文找朋友！
          </button>

          {/* Giant zero-text picture cards for 3.5yo */}
          <div className="grid w-full max-w-2xl grid-cols-1 gap-4 sm:grid-cols-3">
            {round.choices.map((pic, picIdx) => {
              const isRight = solved && pic.id === round.target.id;
              const isWrong = wrongId === pic.id;
              return (
                <button
                  key={isWrong ? `${pic.id}-err-${shakeSeq}` : pic.id}
                  type="button"
                  aria-label={`图片选项 ${picIdx + 1}`}
                  disabled={solved}
                  onClick={() => handleTapPicture(pic)}
                  className={`flex h-48 flex-col items-center justify-center gap-2 rounded-3xl border-2 p-5 transition active:scale-95 ${
                    isRight
                      ? "scale-105 border-[#388660] bg-[#EBF7F0] ring-4 ring-[#388660]/25"
                      : isWrong
                        ? "animate-shake border-[#D96B43] bg-[#FFF5EE]"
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
                    <Volume2 className="h-5 w-5" />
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
