import { ArrowLeft, Music, Sparkles, Star, Volume2 } from "lucide-react";
import { type ReactElement, useCallback, useEffect, useState } from "react";
import { apiClient } from "../services/apiClient";
import { speakText, stopSpeaking } from "../speech/speechBridge";
import { playGentleNudge, playSuccessChime, playTapPop } from "../speech/soundEffects";
import type { ChildProfile } from "../types/api";
import { CelebrationBurst } from "../visualizers/CelebrationBurst";
import { TokenIllustration } from "../visualizers/SvgIcons";

interface Props {
  child: ChildProfile;
  onBack: () => void;
}

interface PictureItem {
  id: string;
  word: string;
  iconKey: string;
  cueEn: string;
}

const TODDLER_PICTURES: PictureItem[] = [
  { id: "duck", word: "duck", iconKey: "duck", cueEn: "Quack, quack! Where is the yellow duck? Tap the duck!" },
  { id: "cat", word: "cat", iconKey: "cat", cueEn: "Meow, meow! Can you find the cute cat? Tap the cat!" },
  { id: "dog", word: "dog", iconKey: "dog", cueEn: "Woof, woof! Point to the happy dog! Dog!" },
  { id: "frog", word: "frog", iconKey: "frog", cueEn: "Ribbit, ribbit! Where is the green frog? Tap the frog!" },
  { id: "bear", word: "bear", iconKey: "bear", cueEn: "Grrr! Look for the big brown bear! Bear!" },
  { id: "rabbit", word: "rabbit", iconKey: "rabbit", cueEn: "Hop, hop! Find the cute pink rabbit! Rabbit!" },
  { id: "apple", word: "apple", iconKey: "apple", cueEn: "Yummy! Where is the red apple? Tap the apple!" },
  { id: "banana", word: "banana", iconKey: "banana", cueEn: "Yummy! Can you touch the yellow banana? Banana!" },
  { id: "car", word: "car", iconKey: "car", cueEn: "Vroom, vroom! Find the little blue car! Car!" },
  { id: "bus", word: "bus", iconKey: "bus", cueEn: "Beep, beep! Tap the big yellow bus! Bus!" },
  { id: "sun", word: "sun", iconKey: "sun", cueEn: "Look up! Where is the bright warm sun? Sun!" },
  { id: "star", word: "star", iconKey: "star", cueEn: "Twinkle, twinkle! Tap the shiny yellow star! Star!" },
];

interface RhythmChant {
  id: string;
  titleZh: string;
  iconKey: string;
  bg: string;
  chantEn: string;
  actionTipZh: string;
}

const RHYTHM_CHANTS: RhythmChant[] = [
  {
    id: "chant_frog",
    titleZh: "青蛙跳一跳",
    iconKey: "frog",
    bg: "#EBF7F0",
    chantEn: "Green frog, green frog, jump, jump, jump! One, two, three, jump up high!",
    actionTipZh: "和弟弟一起蹲下学青蛙高高跳 3 次！",
  },
  {
    id: "chant_duck",
    titleZh: "小黄鸭游泳",
    iconKey: "duck",
    bg: "#FEFCE8",
    chantEn: "Yellow duck, yellow duck, quack, quack, quack! Swim, swim, swim in the sunny pond!",
    actionTipZh: "挥舞小手臂学小黄鸭划水，一起喊 Quack Quack！",
  },
  {
    id: "chant_clap",
    titleZh: "拍手转个圈",
    iconKey: "clap",
    bg: "#FFF5EE",
    chantEn: "Clap your hands! Clap, clap, clap! Spin around! Spin, spin, spin! Now STOP!",
    actionTipZh: "拍拍手、转个圈，听到 STOP 瞬间定住变木头人！",
  },
  {
    id: "chant_bear",
    titleZh: "大熊咚咚走",
    iconKey: "bear",
    bg: "#FFF8EB",
    chantEn: "Big brown bear, stomp, stomp, stomp! Sleepy bear, shhh, go to sleep!",
    actionTipZh: "重重踏步学大熊走路，听到 sleep 立刻假装闭眼睡觉！",
  },
  {
    id: "chant_bus",
    titleZh: "小巴士嘀嘀",
    iconKey: "bus",
    bg: "#EFF6FF",
    chantEn: "Yellow bus, beep, beep, beep! Wheels go round and round, all through the town!",
    actionTipZh: "双手在胸前转圈当车轮，大喊 Beep Beep 按喇叭！",
  },
  {
    id: "chant_star",
    titleZh: "闪闪小星星",
    iconKey: "star",
    bg: "#F5F3FF",
    chantEn: "Twinkle, twinkle, little star! Open and shut your hands! Goodnight, sweet star!",
    actionTipZh: "张开再握紧小手一闪一闪，超适合睡前哄睡！",
  },
];

interface ListenRound {
  target: PictureItem;
  choices: PictureItem[];
}

function buildListenRound(): ListenRound {
  const pool = [...TODDLER_PICTURES].sort(() => Math.random() - 0.5);
  const target = pool[0] ?? TODDLER_PICTURES[0];
  const choices = pool.slice(0, 3).sort(() => Math.random() - 0.5);
  return { target, choices };
}

export function ToddlerEnglishView({ child, onBack }: Props): ReactElement {
  const [tab, setTab] = useState<"listen" | "chants">("listen");
  const [round, setRound] = useState<ListenRound>(() => buildListenRound());
  const [solved, setSolved] = useState(false);
  const [wrongId, setWrongId] = useState<string | null>(null);
  const [activeChantId, setActiveChantId] = useState<string | null>(null);
  const [stars, setStars] = useState(0);
  const [burstKey, setBurstKey] = useState(0);

  const startNextListen = useCallback(() => {
    const next = buildListenRound();
    setRound(next);
    setSolved(false);
    setWrongId(null);
    void speakText(next.target.cueEn, "en-US");
  }, []);

  useEffect(() => {
    stopSpeaking();
    if (tab === "listen") {
      startNextListen();
    }
    return () => stopSpeaking();
  }, [tab, startNextListen]);

  const handleTapPicture = (pic: PictureItem) => {
    if (solved) return;
    if (pic.id === round.target.id) {
      playSuccessChime();
      setSolved(true);
      setWrongId(null);
      setStars((s) => s + 1);
      setBurstKey((k) => k + 1);
      void speakText(`Yay! ${pic.word}! Great job!`, "en-US");
      apiClient.recordEnglishLabPracticeSafe(child.id, {
        skillId: "toddler_en_listen",
        correct: true,
        detailNote: pic.word,
      });
    } else {
      playGentleNudge();
      setWrongId(pic.id);
      void speakText(`That is ${pic.word}! ${round.target.cueEn}`, "en-US");
    }
  };

  const handlePlayChant = (ch: RhythmChant) => {
    playTapPop();
    setActiveChantId(ch.id);
    setStars((s) => s + 1);
    setBurstKey((k) => k + 1);
    void speakText(ch.chantEn, "en-US");
    apiClient.recordEnglishLabPracticeSafe(child.id, {
      skillId: "toddler_en_chant",
      correct: true,
      detailNote: ch.id,
    });
  };

  return (
    <div className="mx-auto flex min-h-screen max-w-4xl flex-col gap-5 px-4 pb-10 pt-3 sm:px-8 sm:pt-5">
      <CelebrationBurst burstKey={burstKey} />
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
          key={`star-${burstKey}`}
          className={`inline-flex items-center gap-1.5 rounded-full border-2 border-[#D89216]/45 bg-[#FEF6E0] px-4 py-1.5 text-sm font-extrabold text-[#7D520A] ${
            burstKey > 0 ? "animate-star-bump" : ""
          }`}
        >
          <Star className="h-4 w-4 fill-[#D89216] text-[#D89216]" />
          小耳朵星 × {stars}
        </div>
      </header>

      <nav className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => {
            playTapPop();
            setTab("listen");
          }}
          className={`tactile-btn flex items-center justify-center gap-2.5 rounded-2xl py-3 text-base font-extrabold ${
            tab === "listen"
              ? "border-[#2B241E] bg-[#F6D58E] shadow-sm"
              : "border-[#2B241E]/18 bg-[#FFFDF8]"
          }`}
        >
          <TokenIllustration iconKey="duck" size={34} />
          纯图听音寻宝（零字母）
        </button>
        <button
          type="button"
          onClick={() => {
            playTapPop();
            setTab("chants");
          }}
          className={`tactile-btn flex items-center justify-center gap-2.5 rounded-2xl py-3 text-base font-extrabold ${
            tab === "chants"
              ? "border-[#2B241E] bg-[#F6D58E] shadow-sm"
              : "border-[#2B241E]/18 bg-[#FFFDF8]"
          }`}
        >
          <Music className="h-5 w-5 text-[#D96B43]" />
          韵律拍手小歌谣（6 首）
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
            {round.choices.map((pic) => {
              const isRight = solved && pic.id === round.target.id;
              const isWrong = wrongId === pic.id;
              return (
                <button
                  key={pic.id}
                  type="button"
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
                  🕺 亲子动作：{ch.actionTipZh}
                </p>
              </button>
            );
          })}
        </section>
      )}
    </div>
  );
}
