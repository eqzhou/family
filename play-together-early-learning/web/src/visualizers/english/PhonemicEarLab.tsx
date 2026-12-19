import { Ear, Music, Sparkles, Volume2 } from "lucide-react";
import { type ReactElement, useEffect, useState } from "react";
import {
  BEGINNING_SOUND_ROUNDS,
  type EarWordOption,
  RHYME_ROUNDS,
} from "../../data/phonicsCatalog";
import {
  ENDING_SOUND_ROUNDS,
  MIDDLE_VOWEL_ROUNDS,
  ODD_ONE_OUT_ROUNDS,
  SYLLABLE_CLAP_ROUNDS,
} from "../../data/phonicsExtraData";
import { apiClient } from "../../services/apiClient";
import { speakSequence, speakText, stopSpeaking } from "../../speech/speechBridge";
import { playGentleNudge, playSuccessChime, playTapPop } from "../../speech/soundEffects";
import { TokenIllustration } from "../SvgIcons";

interface Props {
  childId: string;
  onStarEarned: () => void;
}

type EarMode = "rhyme" | "beginning" | "ending" | "vowel" | "syllable" | "odd";

const MODE_META: Array<{ id: EarMode; label: string }> = [
  { id: "rhyme", label: "押韵好朋友" },
  { id: "beginning", label: "听首音" },
  { id: "ending", label: "听尾音" },
  { id: "vowel", label: "短元音辨析" },
  { id: "syllable", label: "拍手数音节" },
  { id: "odd", label: "挑异类" },
];

function shuffleOptions(items: EarWordOption[]): EarWordOption[] {
  return [...items].sort(() => Math.random() - 0.5);
}

function resolvePromptRound(mode: EarMode, idx: number): {
  promptEn: string;
  bannerZh: string;
  anchor: EarWordOption;
  targetWord: string;
  options: EarWordOption[];
  explainZh: string;
  syllableParts?: string[];
  syllableCount?: 1 | 2 | 3;
} {
  if (mode === "rhyme") {
    const r = RHYME_ROUNDS[idx % RHYME_ROUNDS.length];
    return {
      promptEn: `Listen! ${r.anchor.word}... Which picture rhymes with ${r.anchor.word}?`,
      bannerZh: "不看字母用耳朵听！哪张图的尾音和它押韵？",
      anchor: r.anchor, targetWord: r.match.word,
      options: shuffleOptions([r.match, ...r.distractors]),
      explainZh: `${r.anchor.word} 和 ${r.match.word} 尾音都是 ${r.rhymeFamilyLabel}！`,
    };
  }
  if (mode === "beginning") {
    const b = BEGINNING_SOUND_ROUNDS[idx % BEGINNING_SOUND_ROUNDS.length];
    return {
      promptEn: `Listen! ${b.soundCueTts}, ${b.soundCueTts}, ${b.anchor.word}! Which starts with ${b.soundCueTts}?`,
      bannerZh: "听开头第一个音！哪张图和它同一个首音？",
      anchor: b.anchor, targetWord: b.match.word,
      options: shuffleOptions([b.match, ...b.distractors]),
      explainZh: `${b.anchor.word} 和 ${b.match.word} 首音都是 ${b.letter.toUpperCase()} 的自然音！`,
    };
  }
  if (mode === "ending") {
    const e = ENDING_SOUND_ROUNDS[idx % ENDING_SOUND_ROUNDS.length];
    return {
      promptEn: `Listen to the ending sound of ${e.anchor.word}! ${e.soundCueTts}! Which word ends with ${e.soundCueTts}?`,
      bannerZh: `竖起小耳朵听最后一个尾音 ${e.soundLabel}！`,
      anchor: e.anchor, targetWord: e.match.word,
      options: shuffleOptions([e.match, ...e.distractors]),
      explainZh: `${e.anchor.word} 和 ${e.match.word} 尾音都是 ${e.soundLabel}！`,
    };
  }
  if (mode === "vowel") {
    const v = MIDDLE_VOWEL_ROUNDS[idx % MIDDLE_VOWEL_ROUNDS.length];
    return {
      promptEn: `Listen to the middle sound in ${v.anchor.word}: ${v.soundCueTts}! Which word has ${v.soundCueTts}?`,
      bannerZh: "听单词肚子里的短元音！哪张图中间声音一样？",
      anchor: v.anchor, targetWord: v.match.word,
      options: shuffleOptions([v.match, ...v.distractors]),
      explainZh: `${v.anchor.word} 和 ${v.match.word} 中间都是短元音 ${v.vowel.toUpperCase()}！`,
    };
  }
  if (mode === "odd") {
    const o = ODD_ONE_OUT_ROUNDS[idx % ODD_ONE_OUT_ROUNDS.length];
    return {
      promptEn: o.promptEn,
      bannerZh: `听一听三个词，找出不属于「${o.ruleLabel}」的小捣蛋！`,
      anchor: o.rhymeItems[0], targetWord: o.oddItem.word,
      options: shuffleOptions([...o.rhymeItems, o.oddItem]),
      explainZh: `抓到小捣蛋 ${o.oddItem.word} 啦！另外两个才是 ${o.ruleLabel} 好朋友～`,
    };
  }
  const s = SYLLABLE_CLAP_ROUNDS[idx % SYLLABLE_CLAP_ROUNDS.length];
  return {
    promptEn: `Clap the beats for ${s.word}! How many claps?`,
    bannerZh: "边听边拍手！这个单词可以拍几下（几个音节）？",
    anchor: { word: s.word, iconKey: s.iconKey }, targetWord: String(s.syllables),
    options: [], explainZh: `${s.parts.join(" · ")} —— 一共拍 ${s.syllables} 下！`,
    syllableParts: s.parts, syllableCount: s.syllables,
  };
}

export function PhonemicEarLab({ childId, onStarEarned }: Props): ReactElement {
  const [mode, setMode] = useState<EarMode>("rhyme");
  const [roundIdx, setRoundIdx] = useState(0);
  const [round, setRound] = useState(() => resolvePromptRound("rhyme", 0));
  const [solved, setSolved] = useState(false);
  const [attempts, setAttempts] = useState(0);
  const [wrongKey, setWrongKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState("");
  const [claps, setClaps] = useState(0);

  useEffect(() => {
    void speakText(round.promptEn, "en-US", { style: "phonics_clear" });
    return () => stopSpeaking();
  }, [round]);

  const switchRound = (nextMode: EarMode, nextIdx: number) => {
    stopSpeaking();
    setMode(nextMode);
    setRoundIdx(nextIdx);
    setRound(resolvePromptRound(nextMode, nextIdx));
    setSolved(false);
    setAttempts(0);
    setWrongKey(null);
    setFeedback("");
    setClaps(0);
  };

  const handleCorrect = (detail: string) => {
    playSuccessChime();
    setSolved(true);
    setWrongKey(null);
    setFeedback(round.explainZh);
    onStarEarned();
    void speakText(`Awesome! ${round.anchor.word}!`, "en-US", { style: "phonics_clear" });
    apiClient.recordEnglishLabPracticeSafe(childId, {
      skillId: "phonemic_rhyme",
      correct: true,
      attemptNumber: attempts + 1,
      detailNote: detail,
    });
  };

  const handleWrong = (key: string, spoken: string) => {
    playGentleNudge();
    setAttempts((a) => a + 1);
    setWrongKey(key);
    setFeedback("再竖起小耳朵点喇叭对比听一遍哦！");
    void speakText(spoken, "en-US", { style: "phonics_clear" });
    apiClient.recordEnglishLabPracticeSafe(childId, {
      skillId: "phonemic_rhyme",
      correct: false,
      attemptNumber: attempts + 1,
      detailNote: `miss:${mode}:${key}`,
    });
  };

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="flex flex-wrap items-center justify-center gap-2">
        {MODE_META.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => {
              playTapPop();
              switchRound(m.id, 0);
            }}
            className={`tactile-btn inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-extrabold sm:text-sm ${
              mode === m.id
                ? "border-[#2B241E] bg-[#F6D58E] text-[#2B241E]"
                : "border-[#2B241E]/22 bg-[#FFFDF8] text-[#68594B]"
            }`}
          >
            {m.id === "syllable" ? <Music className="h-3.5 w-3.5" /> : <Ear className="h-3.5 w-3.5" />}
            {m.label}
          </button>
        ))}
      </div>

      <div className="flex w-full flex-col items-center gap-4 rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] p-5 sm:p-6">
        <span className="rounded-full bg-[#FEF6E0] px-4 py-1 text-center text-xs font-extrabold text-[#7D520A] sm:text-sm">
          {round.bannerZh}
        </span>

        {mode !== "odd" && (
          <button
            type="button"
            onClick={() => {
              playTapPop();
              if (mode === "syllable" && round.syllableParts) {
                void speakSequence(
                  round.syllableParts.map((p) => ({ text: p, lang: "en-US" as const, style: "phonics_clear" })),
                );
              } else {
                void speakText(round.promptEn, "en-US", { style: "phonics_clear" });
              }
            }}
            className="flex items-center gap-4 rounded-3xl border-2 border-[#2B241E] bg-[#FFF8EB] px-6 py-3.5 shadow-sm transition hover:scale-103 active:scale-95"
          >
            <TokenIllustration iconKey={round.anchor.iconKey} size={82} />
            <div className="flex flex-col items-start gap-1 text-left">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F6D58E] px-3 py-1 text-xs font-extrabold">
                <Volume2 className="h-4 w-4" /> 点我反复听示范
              </span>
              {(solved || mode === "syllable") && (
                <span className="text-xl font-extrabold text-[#2B241E]">
                  {solved && round.syllableParts ? round.syllableParts.join(" · ") : round.anchor.word}
                </span>
              )}
            </div>
          </button>
        )}

        {mode === "syllable" ? (
          <div className="flex flex-col items-center gap-4">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  playTapPop();
                  setClaps((c) => (c >= 4 ? 1 : c + 1));
                }}
                className="rounded-full border-2 border-[#2B241E] bg-[#FFF5EE] px-5 py-2 text-sm font-extrabold text-[#9C441F]"
              >
                拍一下打节拍 ({claps} 下)
              </button>
            </div>
            <div className="grid grid-cols-3 gap-3">
              {([1, 2, 3] as const).map((cnt) => (
                <button
                  key={cnt}
                  type="button"
                  disabled={solved}
                  onClick={() => {
                    if (cnt === round.syllableCount) {
                      handleCorrect(`syllable:${round.anchor.word}:${cnt}`);
                    } else {
                      handleWrong(String(cnt), round.anchor.word);
                    }
                  }}
                  className={`flex h-20 w-24 flex-col items-center justify-center rounded-2xl border-2 text-2xl font-extrabold transition ${
                    solved && cnt === round.syllableCount
                      ? "border-[#388660] bg-[#388660] text-white"
                      : wrongKey === String(cnt)
                        ? "animate-shake border-[#D96B43] bg-[#FFF5EE] text-[#D96B43]"
                        : "border-[#2B241E] bg-[#FAF6EE] hover:bg-[#F6D58E]"
                  }`}
                >
                  <span>{cnt} 下</span>
                  <span className="text-[11px] font-bold opacity-75">{"👏".repeat(cnt)}</span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="grid w-full max-w-xl grid-cols-1 gap-3.5 sm:grid-cols-3">
            {round.options.map((opt) => {
              const isCorrect = solved && opt.word === round.targetWord;
              const isWrong = wrongKey === opt.word;
              return (
                <div
                  key={opt.word}
                  className={`relative flex flex-col items-center rounded-3xl border-2 p-3.5 transition ${
                    isCorrect
                      ? "scale-105 border-[#388660] bg-[#EBF7F0] ring-4 ring-[#388660]/25"
                      : isWrong
                        ? "animate-shake border-[#D96B43] bg-[#FFF5EE]"
                        : "border-[#2B241E] bg-[#FAF6EE] hover:-translate-y-1 hover:bg-[#FFF9EB]"
                  }`}
                >
                  <button
                    type="button"
                    aria-label={`先听一听 ${opt.word}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      playTapPop();
                      void speakText(opt.word, "en-US");
                    }}
                    className="absolute right-2.5 top-2.5 flex h-8 w-8 items-center justify-center rounded-full border border-[#2B241E]/25 bg-white hover:bg-[#F6D58E]"
                  >
                    <Volume2 className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    disabled={solved}
                    onClick={() => {
                      if (opt.word === round.targetWord) handleCorrect(`${mode}:${round.anchor.word}-${opt.word}`);
                      else handleWrong(opt.word, `${opt.word}... listen again!`);
                    }}
                    className="flex w-full flex-col items-center gap-2 pt-3"
                  >
                    <TokenIllustration iconKey={opt.iconKey} size={78} />
                    <span className="rounded-full bg-white px-3 py-0.5 text-sm font-extrabold">
                      {solved || mode === "odd" ? opt.word : "点我选它"}
                    </span>
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {solved && (
          <button
            type="button"
            onClick={() => {
              playTapPop();
              switchRound(mode, roundIdx + 1);
            }}
            className="animate-pop rounded-full border-2 border-[#2B241E] bg-[#D96B43] px-7 py-3 text-base font-extrabold text-white"
          >
            再来一题磨耳朵 →
          </button>
        )}
      </div>

      {feedback && (
        <div
          className={`flex items-center gap-2 rounded-2xl px-5 py-3 text-center text-sm font-extrabold ${
            solved ? "bg-[#EBF7F0] text-[#388660]" : "bg-[#FFF5EE] text-[#D96B43]"
          }`}
        >
          <Sparkles className="h-4 w-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}
    </div>
  );
}
