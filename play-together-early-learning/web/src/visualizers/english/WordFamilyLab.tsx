import { BookOpen, Mic, Sparkles, Volume2 } from "lucide-react";
import { type ReactElement, useEffect, useRef, useState } from "react";
import { getLetterPhonemeTts } from "../../data/phonicsCatalog";
import { CVC_WORD_FAMILIES, type WordFamilyDef } from "../../data/wordFamiliesAndSight";
import { apiClient } from "../../services/apiClient";
import { heardTargetWord } from "../../services/vocabQuiz";
import {
  canUseMicrophone,
  recordAndTranscribe,
  speakSequence,
  speakText,
  stopSpeaking,
} from "../../speech/speechBridge";
import { playMarimbaStep, playSuccessChime, playTapPop } from "../../speech/soundEffects";
import { TokenIllustration } from "../SvgIcons";
import { PhonicsSpellPanel } from "./PhonicsSpellPanel";

interface Props {
  childId: string;
  onStarEarned: () => void;
}

const VOWEL_FILTERS = ["all", "a", "e", "i", "o", "u"] as const;

export function WordFamilyLab({ childId, onStarEarned }: Props): ReactElement {
  const [subTab, setSubTab] = useState<"slider" | "spell" | "advanced">("slider");
  const [vowelFilter, setVowelFilter] = useState<(typeof VOWEL_FILTERS)[number]>("all");
  const [familyIdx, setFamilyIdx] = useState(0);
  const [memberIdx, setMemberIdx] = useState(0);
  const [blendedOnce, setBlendedOnce] = useState(false);
  const [recording, setRecording] = useState(false);
  const [feedback, setFeedback] = useState(
    "涵盖 a/e/i/o/u 五大短元音 14 组词族（40+ 词）！点音块听拼读，或切换「听音拼词」与「Magic-E」。",
  );
  const mountedRef = useRef(true);
  const activeWordRef = useRef("");
  const scoredWordsRef = useRef<Set<string>>(new Set());
  const recordAbortRef = useRef<AbortController | null>(null);

  const visibleFamilies =
    vowelFilter === "all"
      ? CVC_WORD_FAMILIES
      : CVC_WORD_FAMILIES.filter((f) => f.vowel === vowelFilter);
  const family: WordFamilyDef =
    visibleFamilies[familyIdx % Math.max(1, visibleFamilies.length)] ?? CVC_WORD_FAMILIES[0];
  const member = family.members[memberIdx % family.members.length] ?? family.members[0];
  const rimeSuffix = member.word.slice(member.onset.length);
  const rimeTts = member.rimeTtsOverride ?? family.rimeTts;
  activeWordRef.current = member.word;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      recordAbortRef.current?.abort();
      stopSpeaking();
    };
  }, []);

  const onsetPhonemeCue =
    member.onset.length === 1
      ? getLetterPhonemeTts(member.onset)
      : member.onset
          .split("")
          .map((c) => getLetterPhonemeTts(c))
          .join(" ");

  const cancelRecord = () => {
    recordAbortRef.current?.abort();
    recordAbortRef.current = null;
    setRecording(false);
  };

  const handleBlendPlay = async () => {
    cancelRecord();
    const ok = await speakSequence([
      { text: onsetPhonemeCue, lang: "en-US", style: "phonics_clear" },
      { text: rimeTts, lang: "en-US", style: "phonics_clear" },
      { text: member.word, lang: "en-US", style: "phonics_clear" },
    ]);
    if (!ok || !mountedRef.current || activeWordRef.current !== member.word) return;
    playSuccessChime();
    setBlendedOnce(true);
    setFeedback(`太棒啦！${member.onset} + ${rimeSuffix} → ${member.word}！`);
    if (!scoredWordsRef.current.has(member.word)) {
      scoredWordsRef.current.add(member.word);
      onStarEarned();
    }
  };

  const handleVoiceRead = async () => {
    if (recording) return;
    const expected = member.word;
    const controller = new AbortController();
    recordAbortRef.current = controller;
    setRecording(true);
    try {
      const heard = await recordAndTranscribe(2500, { language: "en", signal: controller.signal });
      if (!mountedRef.current || controller.signal.aborted || activeWordRef.current !== expected) return;
      if (!heardTargetWord(heard, expected)) {
        setFeedback(`这次没听清 “${expected}”，再听一遍试试吧。`);
        void speakText(expected, "en-US", { style: "phonics_clear" });
        return;
      }
      playSuccessChime();
      const key = `voice:${expected}`;
      if (!scoredWordsRef.current.has(key)) {
        scoredWordsRef.current.add(key);
        onStarEarned();
        apiClient.recordEnglishLabPracticeSafe(childId, {
          skillId: "cvc_word_family",
          correct: true,
          attemptNumber: 1,
          detailNote: key,
        });
      }
      setFeedback(`听到你读出 “${expected}” 啦！`);
      void speakText(`Awesome! ${expected}!`, "en-US", { style: "phonics_clear" });
    } finally {
      if (recordAbortRef.current === controller) {
        recordAbortRef.current = null;
        if (mountedRef.current) setRecording(false);
      }
    }
  };

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="flex flex-wrap items-center justify-center gap-2">
        {(
          [
            { id: "slider", label: "3阶 CVC 词族滑块 (40+ 词)" },
            { id: "spell", label: "听音拼词挑战" },
            { id: "advanced", label: "4阶 二合字母 & Magic-E" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              playTapPop();
              cancelRecord();
              setSubTab(tab.id);
            }}
            className={`tactile-btn rounded-full border-2 px-4 py-1.5 text-xs font-extrabold sm:text-sm ${
              subTab === tab.id
                ? "border-[#2B241E] bg-[#F6D58E] text-[#2B241E]"
                : "border-[#2B241E]/22 bg-[#FFFDF8] text-[#68594B]"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {subTab !== "slider" ? (
        <PhonicsSpellPanel childId={childId} mode={subTab} onStarEarned={onStarEarned} />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-center gap-1.5">
            {VOWEL_FILTERS.map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => {
                  playTapPop();
                  setVowelFilter(v);
                  setFamilyIdx(0);
                  setMemberIdx(0);
                }}
                className={`rounded-full border px-3 py-1 text-xs font-extrabold ${
                  vowelFilter === v
                    ? "border-[#2B241E] bg-[#388660] text-white"
                    : "border-[#2B241E]/25 bg-white text-[#68594B]"
                }`}
              >
                {v === "all" ? "全部短元音" : `短元音 ${v}`}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2">
            {visibleFamilies.map((fam, idx) => (
              <button
                key={fam.id}
                type="button"
                onClick={() => {
                  playTapPop();
                  cancelRecord();
                  setFamilyIdx(idx);
                  setMemberIdx(0);
                  setBlendedOnce(false);
                  const first = fam.members[0];
                  if (first) void speakText(`${first.word}!`, "en-US", { style: "phonics_clear" });
                }}
                className={`rounded-full border-2 border-[#2B241E] px-3.5 py-1 text-xs font-extrabold sm:text-sm ${
                  family.id === fam.id ? "scale-105 bg-[#F6D58E]" : "bg-[#FFFDF8]"
                }`}
              >
                -{fam.rime}
              </button>
            ))}
          </div>

          <div
            style={{ backgroundColor: family.colorBg }}
            className="flex w-full flex-col items-center gap-4 rounded-3xl border-2 border-[#2B241E] p-5 shadow-sm sm:p-6"
          >
            <div className="flex flex-wrap items-center justify-center gap-2">
              {family.members.map((m, idx) => (
                <button
                  key={m.word}
                  type="button"
                  onClick={() => {
                    playMarimbaStep(idx + 1);
                    cancelRecord();
                    setMemberIdx(idx);
                    setBlendedOnce(false);
                    void speakText(`${m.word}!`, "en-US", { style: "phonics_clear" });
                  }}
                  className={`inline-flex items-center gap-1 rounded-2xl border-2 px-3.5 py-1.5 text-sm font-extrabold transition ${
                    member.word === m.word
                      ? "scale-105 border-[#2B241E] bg-[#388660] text-white"
                      : "border-[#2B241E]/30 bg-white text-[#2B241E]"
                  }`}
                >
                  {m.onset} → {m.word}
                </button>
              ))}
            </div>

            <div className="relative animate-pop">
              <TokenIllustration iconKey={member.iconKey} size={100} />
              {member.badgeEmoji && (
                <span className="absolute -bottom-1 -right-2 text-2xl" aria-hidden="true">
                  {member.badgeEmoji}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => {
                  playMarimbaStep(0);
                  void speakText(onsetPhonemeCue, "en-US", { style: "phonics_clear" });
                }}
                className="flex h-16 min-w-[60px] items-center justify-center rounded-2xl border-2 border-[#2B241E] bg-[#F6D58E] px-3 text-3xl font-extrabold"
              >
                {member.onset}
              </button>
              <span className="text-xl font-extrabold text-[#68594B]">+</span>
              <button
                type="button"
                onClick={() => {
                  playMarimbaStep(3);
                  void speakText(rimeTts, "en-US", { style: "phonics_clear" });
                }}
                className="flex h-16 min-w-[72px] items-center justify-center rounded-2xl border-2 border-[#2B241E] bg-white px-4 text-3xl font-extrabold text-[#D96B43]"
              >
                {rimeSuffix}
              </button>
              <span className="text-xl font-extrabold text-[#68594B]">=</span>
              <button
                type="button"
                onClick={() => void handleBlendPlay()}
                className="flex h-16 items-center justify-center rounded-2xl border-2 border-[#2B241E] bg-[#388660] px-5 text-3xl font-extrabold text-white"
              >
                {member.word}
              </button>
            </div>

            <div className="flex flex-wrap justify-center gap-2.5">
              <button
                type="button"
                onClick={() => void handleBlendPlay()}
                className="inline-flex items-center gap-2 rounded-full border-2 border-[#2B241E] bg-[#F6D58E] px-5 py-2 text-sm font-extrabold"
              >
                <Volume2 className="h-4 w-4" /> 连读拼出 {member.word}
              </button>
              {canUseMicrophone() && (
                <button
                  type="button"
                  disabled={recording}
                  onClick={() => void handleVoiceRead()}
                  className="inline-flex items-center gap-2 rounded-full border-2 border-[#2B241E] bg-[#2F72B0] px-5 py-2 text-sm font-extrabold text-white disabled:opacity-50"
                >
                  <Mic className="h-4 w-4" /> {recording ? "正在听…" : `跟读 ${member.word}`}
                </button>
              )}
            </div>

            <div className="flex w-full max-w-lg flex-col items-center gap-2 rounded-2xl border border-[#2B241E]/20 bg-white p-3.5 text-center">
              <span className="inline-flex items-center gap-1 text-xs font-extrabold text-[#68594B]">
                <BookOpen className="h-3.5 w-3.5 text-[#388660]" /> 可解码绘本小句
              </span>
              <p className="text-lg font-extrabold text-[#2B241E]">{member.decodableSentence}</p>
              <button
                type="button"
                onClick={() => void speakText(member.decodableSentence, "en-US", { style: "story_en" })}
                className="inline-flex items-center gap-1 rounded-full bg-[#FAF6EE] px-4 py-1 text-xs font-extrabold"
              >
                <Volume2 className="h-3.5 w-3.5" /> 朗读整句
              </button>
            </div>
          </div>

          {feedback && (
            <div
              className={`flex items-center gap-2 rounded-2xl px-4 py-2.5 text-center text-sm font-extrabold ${
                blendedOnce ? "bg-[#EBF7F0] text-[#388660]" : "bg-[#FEF6E0] text-[#2B241E]"
              }`}
            >
              <Sparkles className="h-4 w-4 shrink-0" />
              <span>{feedback}</span>
            </div>
          )}
        </>
      )}
    </div>
  );
}
