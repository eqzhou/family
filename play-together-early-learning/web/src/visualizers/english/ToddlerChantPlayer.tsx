import { Moon, Play, Square, Volume2 } from "lucide-react";
import { type ReactElement, useEffect, useRef, useState } from "react";
import { RHYTHM_CHANTS, type RhythmChant } from "../../data/toddlerEnglishData";
import { apiClient } from "../../services/apiClient";
import { formatLocalDateKey } from "../../services/resumeUi";
import { speakText, stopSpeaking } from "../../speech/speechBridge";
import { playTapPop } from "../../speech/soundEffects";
import { TokenIllustration } from "../SvgIcons";

interface Props {
  childId: string;
  onStarChant: (chant: RhythmChant, sourceKey: string) => void;
}

export function ToddlerChantPlayer({ childId, onStarChant }: Props): ReactElement {
  const [activeChantId, setActiveChantId] = useState<string | null>(null);
  const [queueMode, setQueueMode] = useState<"none" | "all" | "bedtime">("none");
  const [beatIdx, setBeatIdx] = useState(0);
  const [audioHint, setAudioHint] = useState("");
  const runEpochRef = useRef(0);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      runEpochRef.current += 1;
      stopSpeaking();
    };
  }, []);

  useEffect(() => {
    if (!activeChantId) {
      setBeatIdx(0);
      return;
    }
    const current = RHYTHM_CHANTS.find((c) => c.id === activeChantId);
    const beatMs = Math.max(380, Math.round(60000 / (current?.bpm ?? 96)));
    const timer = window.setInterval(() => {
      setBeatIdx((b) => (b + 1) % (current?.beats ?? 4));
    }, beatMs);
    return () => window.clearInterval(timer);
  }, [activeChantId]);

  const recordChantDone = (ch: RhythmChant) => {
    const today = formatLocalDateKey();
    onStarChant(ch, `chant:${ch.id}:${today}`);
    apiClient.recordEnglishLabPracticeSafe(childId, {
      skillId: "toddler_en_chant",
      correct: true,
      attemptNumber: 1,
      detailNote: ch.id,
    });
  };

  const stopAll = () => {
    runEpochRef.current += 1;
    stopSpeaking();
    setActiveChantId(null);
    setQueueMode("none");
    setAudioHint("");
  };

  const handlePlaySingle = (ch: RhythmChant) => {
    playTapPop();
    if (activeChantId === ch.id && queueMode === "none") {
      stopAll();
      return;
    }
    const token = ++runEpochRef.current;
    stopSpeaking();
    setQueueMode("none");
    setActiveChantId(ch.id);
    setAudioHint("");
    void speakText(ch.chantEn, "en-US", {
      style: ch.bedtimeFriendly ? "theater_bedtime" : "theater_lively",
    }).then((ok) => {
      if (!mountedRef.current || runEpochRef.current !== token) return;
      setActiveChantId(null);
      if (!ok) {
        setAudioHint("歌谣没播完，点一下可以再听。");
        return;
      }
      recordChantDone(ch);
    });
  };

  const handleSequentialPlay = async (mode: "all" | "bedtime") => {
    playTapPop();
    if (queueMode === mode) {
      stopAll();
      return;
    }
    const token = ++runEpochRef.current;
    stopSpeaking();
    setQueueMode(mode);
    setAudioHint(mode === "bedtime" ? "正在睡前循环轻柔晚安歌谣…" : "正在顺序连播全部 6 首拍手歌谣…");
    const list =
      mode === "bedtime" ? RHYTHM_CHANTS.filter((c) => c.bedtimeFriendly) : RHYTHM_CHANTS;
    let keepGoing = true;
    do {
      for (const ch of list) {
        if (!mountedRef.current || runEpochRef.current !== token) return;
        setActiveChantId(ch.id);
        const ok = await speakText(ch.chantEn, "en-US", {
          style: mode === "bedtime" || ch.bedtimeFriendly ? "theater_bedtime" : "theater_lively",
          speed: mode === "bedtime" ? 0.85 : 1.0,
        });
        if (!mountedRef.current || runEpochRef.current !== token) return;
        if (!ok) {
          keepGoing = false;
          setAudioHint("连播已暂停，点击任意歌谣卡片可继续播放。");
          break;
        }
        recordChantDone(ch);
      }
      if (mode !== "bedtime") keepGoing = false;
    } while (keepGoing && mountedRef.current && runEpochRef.current === token);
    if (mountedRef.current && runEpochRef.current === token) {
      setActiveChantId(null);
      setQueueMode("none");
      setAudioHint(mode === "all" ? "6 首拍手歌谣连播完成啦！" : "");
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-center gap-2.5">
        <button
          type="button"
          onClick={() => void handleSequentialPlay("all")}
          className={`tactile-btn inline-flex items-center gap-1.5 rounded-full border-2 border-[#2B241E] px-5 py-2 text-sm font-extrabold ${
            queueMode === "all" ? "bg-[#D96B43] text-white" : "bg-[#F6D58E] text-[#2B241E]"
          }`}
        >
          {queueMode === "all" ? <Square className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          {queueMode === "all" ? "停止连播" : "一键连播全部 6 首"}
        </button>
        <button
          type="button"
          onClick={() => void handleSequentialPlay("bedtime")}
          className={`tactile-btn inline-flex items-center gap-1.5 rounded-full border-2 border-[#2B241E] px-5 py-2 text-sm font-extrabold ${
            queueMode === "bedtime" ? "bg-[#6366F1] text-white" : "bg-[#EEF2FF] text-[#312E81]"
          }`}
        >
          {queueMode === "bedtime" ? <Square className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          {queueMode === "bedtime" ? "停止睡前循环" : "睡前轻柔循环"}
        </button>
      </div>

      {audioHint && (
        <p role="status" className="text-center text-xs font-extrabold text-[#68594B] sm:text-sm">
          {audioHint}
        </p>
      )}

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {RHYTHM_CHANTS.map((ch) => {
          const active = activeChantId === ch.id;
          return (
            <button
              key={ch.id}
              type="button"
              aria-pressed={active}
              onClick={() => handlePlaySingle(ch)}
              style={{ backgroundColor: ch.bg }}
              className={`flex flex-col items-start gap-3 rounded-3xl border-2 p-5 text-left transition active:scale-[0.98] ${
                active
                  ? "scale-[1.01] border-[#388660] ring-4 ring-[#388660]/20"
                  : "border-[#2B241E] hover:-translate-y-1"
              }`}
            >
              <div className="flex w-full items-center justify-between">
                <div className="flex items-center gap-3">
                  <TokenIllustration iconKey={ch.iconKey} size={60} />
                  <div>
                    <h2 className="text-lg font-extrabold text-[#2B241E] sm:text-xl">
                      {ch.titleZh}
                    </h2>
                    <div className="mt-1 flex items-center gap-1.5" aria-hidden="true">
                      {Array.from({ length: ch.beats }, (_, idx) => (
                        <span
                          key={idx}
                          className={`rounded-full transition-all duration-150 ${
                            active && idx === beatIdx
                              ? "h-3 w-3 scale-125 bg-[#D96B43]"
                              : active
                                ? "h-2.5 w-2.5 bg-[#388660]/45"
                                : "h-2 w-2 bg-[#2B241E]/20"
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                </div>
                <span className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-[#2B241E] bg-[#F6D58E]">
                  {active ? (
                    <Square className="size-5" aria-label="停止" />
                  ) : (
                    <Volume2 className="size-5" />
                  )}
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
    </div>
  );
}
