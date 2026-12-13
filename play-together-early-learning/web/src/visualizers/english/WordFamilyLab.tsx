import { BookOpen, Mic, Sparkles, Volume2 } from "lucide-react";
import { type ReactElement, useEffect, useRef, useState } from "react";
import { getLetterPhonemeTts } from "../../data/phonicsCatalog";
import { CVC_WORD_FAMILIES, type WordFamilyDef } from "../../data/wordFamiliesAndSight";
import { heardTargetWord } from "../../services/vocabQuiz";
import { apiClient } from "../../services/apiClient";
import {
  canUseMicrophone,
  recordAndTranscribe,
  speakSequence,
  speakText,
  stopSpeaking,
} from "../../speech/speechBridge";
import { playMarimbaStep, playSuccessChime, playTapPop } from "../../speech/soundEffects";
import { TokenIllustration } from "../SvgIcons";

interface Props {
  childId: string;
  onStarEarned: () => void;
}

export function WordFamilyLab({ childId, onStarEarned }: Props): ReactElement {
  const [familyIdx, setFamilyIdx] = useState(0);
  const [memberIdx, setMemberIdx] = useState(0);
  const [blendedOnce, setBlendedOnce] = useState(false);
  const [recording, setRecording] = useState(false);
  const [feedback, setFeedback] = useState(
    "先点左边滑块换首字母，再依次点两个音块，听它们怎么神奇地拼成整个单词！",
  );
  const mountedRef = useRef(true);
  const activeWordRef = useRef("");
  const scoredWordsRef = useRef<Set<string>>(new Set());
  const recordAbortRef = useRef<AbortController | null>(null);

  const family: WordFamilyDef = CVC_WORD_FAMILIES[familyIdx] ?? CVC_WORD_FAMILIES[0];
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

  const cancelOngoingRecord = () => {
    recordAbortRef.current?.abort();
    recordAbortRef.current = null;
    setRecording(false);
  };

  const handleSelectFamily = (idx: number) => {
    playTapPop();
    cancelOngoingRecord();
    setFamilyIdx(idx);
    setMemberIdx(0);
    setBlendedOnce(false);
    const nextFam = CVC_WORD_FAMILIES[idx] ?? CVC_WORD_FAMILIES[0];
    const first = nextFam.members[0];
    if (first) {
      const famTitle = nextFam.label ?? `-${nextFam.rime} 词族`;
      setFeedback(`切换到 ${famTitle}！试试拼出 ${first.word} 吧！`);
      void speakText(`${first.word}!`, "en-US", { style: "phonics_clear" });
    }
  };

  const handleSelectMember = (idx: number) => {
    playMarimbaStep(idx + 1);
    cancelOngoingRecord();
    setMemberIdx(idx);
    setBlendedOnce(false);
    const next = family.members[idx];
    if (next) {
      void speakText(`${next.word}!`, "en-US", { style: "phonics_clear" });
    }
  };

  const handleBlendPlay = async () => {
    cancelOngoingRecord();
    const completed = await speakSequence([
      { text: onsetPhonemeCue, lang: "en-US", style: "phonics_clear" },
      { text: rimeTts, lang: "en-US", style: "phonics_clear" },
      { text: member.word, lang: "en-US", style: "phonics_clear" },
    ]);
    if (!completed || !mountedRef.current || activeWordRef.current !== member.word) return;
    playSuccessChime();
    setBlendedOnce(true);
    setFeedback(`太棒啦！${member.onset} + ${rimeSuffix} → ${member.word}！试着跟读下面整句绘本小句子吧！`);
    if (!scoredWordsRef.current.has(member.word)) {
      scoredWordsRef.current.add(member.word);
      onStarEarned();
    }
  };

  const handleVoiceRead = async () => {
    if (recording) return;
    const expectedWord = member.word;
    const controller = new AbortController();
    recordAbortRef.current = controller;
    setRecording(true);
    try {
      const heard = await recordAndTranscribe(2500, { language: "en", signal: controller.signal });
      if (!mountedRef.current || controller.signal.aborted || activeWordRef.current !== expectedWord) {
        return;
      }
      if (!heardTargetWord(heard, expectedWord)) {
        setFeedback(`这次没听清 “${expectedWord}”。可以再听一遍，准备好了再读。`);
        void speakText(expectedWord, "en-US", { style: "phonics_clear" });
        return;
      }
      playSuccessChime();
      const voiceKey = `voice:${expectedWord}`;
      if (!scoredWordsRef.current.has(voiceKey)) {
        scoredWordsRef.current.add(voiceKey);
        onStarEarned();
        apiClient.recordEnglishLabPracticeSafe(childId, {
          skillId: "cvc_word_family",
          correct: true,
          detailNote: voiceKey,
        });
      }
      setFeedback(`听到你读出 “${expectedWord}” 啦！`);
      void speakText(`Awesome! ${expectedWord}!`, "en-US", { style: "phonics_clear" });
    } finally {
      if (recordAbortRef.current === controller) {
        recordAbortRef.current = null;
        if (mountedRef.current) setRecording(false);
      }
    }
  };

  return (
    <div className="flex flex-col items-center gap-5">
      {/* Word family selector pills */}
      <div className="flex flex-wrap items-center justify-center gap-2">
        {CVC_WORD_FAMILIES.map((fam, idx) => (
          <button
            key={fam.id}
            type="button"
            onClick={() => handleSelectFamily(idx)}
            className={`rounded-full border-2 border-[#2B241E] px-4 py-1.5 text-sm font-extrabold transition ${
              familyIdx === idx ? "scale-105 bg-[#F6D58E]" : "bg-[#FFFDF8] hover:bg-[#FFF9EB]"
            }`}
          >
            {fam.label ?? `-${fam.rime} 词族`}
          </button>
        ))}
      </div>

      {/* Main slider stage */}
      <div
        style={{ backgroundColor: family.colorBg }}
        className="flex w-full flex-col items-center gap-5 rounded-3xl border-2 border-[#2B241E] p-5 shadow-sm sm:p-7"
      >
        {/* Onset switcher pills */}
        <div className="flex flex-wrap items-center justify-center gap-2.5">
          <span className="text-xs font-extrabold text-[#68594B]">
            {family.label ? "切换拼读单词：" : "滑动换开头字母："}
          </span>
          {family.members.map((m, idx) => (
            <button
              key={m.word}
              type="button"
              onClick={() => handleSelectMember(idx)}
              className={`inline-flex items-center gap-1.5 rounded-2xl border-2 px-4 py-2 text-base font-extrabold transition active:scale-95 ${
                memberIdx === idx
                  ? "border-[#2B241E] bg-[#388660] text-white scale-105"
                  : "border-[#2B241E]/35 bg-white text-[#2B241E]"
              }`}
            >
              <span>{m.onset}</span>
              <span className="text-xs opacity-80">→ {m.word}</span>
            </button>
          ))}
        </div>

        {/* Visual + onset + rime magnetic tiles */}
        <div className="flex flex-col items-center gap-4">
          <div key={member.word} className="animate-pop">
            <TokenIllustration iconKey={member.iconKey} size={108} />
          </div>

          <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-3">
            <button
              type="button"
              onClick={() => {
                playMarimbaStep(0);
                void speakText(onsetPhonemeCue, "en-US", { style: "phonics_clear" });
              }}
              className="flex h-15 min-w-[54px] items-center justify-center rounded-2xl border-2 border-[#2B241E] bg-[#F6D58E] px-3 text-2xl font-extrabold text-[#2B241E] shadow-sm transition active:scale-95 sm:h-20 sm:min-w-[76px] sm:px-4 sm:text-4xl"
            >
              {member.onset}
            </button>

            <span className="text-lg font-extrabold text-[#68594B] sm:text-2xl">+</span>

            <button
              type="button"
              onClick={() => {
                playMarimbaStep(3);
                void speakText(rimeTts, "en-US", { style: "phonics_clear" });
              }}
              className="flex h-15 min-w-[66px] items-center justify-center rounded-2xl border-2 border-[#2B241E] bg-white px-3 text-2xl font-extrabold text-[#D96B43] shadow-sm transition active:scale-95 sm:h-20 sm:min-w-[96px] sm:px-5 sm:text-4xl"
            >
              {rimeSuffix}
            </button>

            <span className="text-lg font-extrabold text-[#68594B] sm:text-2xl">=</span>

            <button
              type="button"
              onClick={() => void handleBlendPlay()}
              className="flex h-15 items-center justify-center rounded-2xl border-2 border-[#2B241E] bg-[#388660] px-3.5 text-2xl font-extrabold text-white shadow-sm transition hover:scale-105 active:scale-95 sm:h-20 sm:px-5 sm:text-4xl"
            >
              {member.word}
            </button>
          </div>
        </div>

        {/* Action buttons: Blend sound & Voice read */}
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => void handleBlendPlay()}
            className="inline-flex items-center gap-2 rounded-full border-2 border-[#2B241E] bg-[#F6D58E] px-6 py-2.5 text-sm font-extrabold text-[#2B241E] active:scale-95"
          >
            <Volume2 className="h-5 w-5" /> 魔法连读：{member.onset} - {rimeSuffix} → {member.word}!
          </button>

          {canUseMicrophone() && (
            <button
              type="button"
              disabled={recording}
              onClick={() => void handleVoiceRead()}
              className="inline-flex items-center gap-2 rounded-full border-2 border-[#2B241E] bg-[#2F72B0] px-5 py-2.5 text-sm font-extrabold text-white active:scale-95 disabled:opacity-50"
            >
              <Mic className="h-4 w-4" /> {recording ? "正在听你读..." : `开口跟读 ${member.word}`}
            </button>
          )}
        </div>

        {/* Mini decodable sentence reader */}
        <div className="flex w-full max-w-lg flex-col items-center gap-2 rounded-2xl border-2 border-[#2B241E]/20 bg-white p-4 text-center">
          <span className="inline-flex items-center gap-1 text-xs font-extrabold text-[#68594B]">
            <BookOpen className="h-3.5 w-3.5 text-[#388660]" /> 可解码绘本小句（点整句或单个词朗读）
          </span>
          <div className="flex flex-wrap justify-center gap-1.5 text-xl font-extrabold text-[#2B241E]">
            {member.decodableSentence.trim().split(/\s+/).map((tok, i) => {
              const spokenWord = tok.replace(/^[^a-zA-Z]+|[^a-zA-Z]+$/g, "");
              const isFocus = spokenWord.toLowerCase() === member.word.toLowerCase();
              return (
                <button
                  key={i}
                  type="button"
                  onClick={() => void speakText(spokenWord || tok, "en-US")}
                  className={`rounded-lg px-1.5 py-0.5 hover:bg-[#F6D58E] ${
                    isFocus ? "bg-[#F6D58E]/80 underline decoration-2" : ""
                  }`}
                >
                  {tok}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => void speakText(member.decodableSentence, "en-US", { style: "story_en" })}
            className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-[#FAF6EE] px-4 py-1 text-xs font-extrabold text-[#2B241E] hover:bg-[#F6D58E]"
          >
            <Volume2 className="h-3.5 w-3.5" /> 朗读整句
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`flex items-center gap-2 rounded-2xl px-5 py-3 text-center text-sm font-extrabold ${
            blendedOnce ? "bg-[#EBF7F0] text-[#388660]" : "bg-[#FEF6E0] text-[#2B241E]"
          }`}
        >
          <Sparkles className="h-4 w-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}
    </div>
  );
}
