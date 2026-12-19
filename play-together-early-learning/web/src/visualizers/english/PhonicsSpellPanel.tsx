import { Sparkles, Volume2 } from "lucide-react";
import { type ReactElement, useEffect, useState } from "react";
import { getLetterPhonemeTts } from "../../data/phonicsCatalog";
import { CVC_WORD_FAMILIES, type WordFamilyMember } from "../../data/wordFamiliesAndSight";
import { apiClient } from "../../services/apiClient";
import { speakSequence, speakText, stopSpeaking } from "../../speech/speechBridge";
import { playGentleNudge, playSuccessChime, playTapPop } from "../../speech/soundEffects";
import { TokenIllustration } from "../SvgIcons";
import { PhonicsAdvancedPanel } from "./PhonicsAdvancedPanel";

interface Props {
  childId: string;
  mode: "spell" | "advanced";
  onStarEarned: () => void;
}

const THREE_LETTER_CVC: WordFamilyMember[] = CVC_WORD_FAMILIES.flatMap((f) => f.members).filter(
  (m) => m.word.length === 3,
);
const CONSONANTS = ["b", "c", "d", "f", "g", "h", "k", "l", "m", "n", "p", "r", "s", "t", "v", "w"];
const VOWELS = ["a", "e", "i", "o", "u"];

type SpellKind = "onset" | "vowel" | "tiles";

function buildSpellRound(prevWord?: string): {
  member: WordFamilyMember;
  kind: SpellKind;
  choices: string[];
} {
  const pool = THREE_LETTER_CVC.filter((m) => m.word !== prevWord);
  const member = pool[Math.floor(Math.random() * pool.length)] ?? THREE_LETTER_CVC[0];
  const kinds: SpellKind[] = ["onset", "vowel", "tiles"];
  const kind = kinds[Math.floor(Math.random() * kinds.length)];
  const [c1, v, c2] = member.word.split("");
  if (kind === "onset") {
    const others = CONSONANTS.filter((ch) => ch !== c1)
      .sort(() => Math.random() - 0.5)
      .slice(0, 3);
    return { member, kind, choices: [c1, ...others].sort(() => Math.random() - 0.5) };
  }
  if (kind === "vowel") {
    return { member, kind, choices: [...VOWELS] };
  }
  const extra = CONSONANTS.filter((ch) => ch !== c1 && ch !== c2)
    .sort(() => Math.random() - 0.5)
    .slice(0, 2);
  return { member, kind, choices: [c1, v, c2, ...extra].sort(() => Math.random() - 0.5) };
}

export function PhonicsSpellPanel({ childId, mode, onStarEarned }: Props): ReactElement {
  const [round, setRound] = useState(() => buildSpellRound());
  const [tileTray, setTileTray] = useState<string[]>([]);
  const [solved, setSolved] = useState(false);
  const [attempts, setAttempts] = useState(0);
  const [wrongCh, setWrongCh] = useState<string | null>(null);
  const [feedback, setFeedback] = useState("");

  useEffect(() => {
    if (mode === "spell") {
      void speakText(round.member.word, "en-US", { style: "phonics_clear" });
    }
    return () => stopSpeaking();
  }, [mode, round]);

  const recordResult = (ok: boolean, note: string, nextAttempt: number) => {
    apiClient.recordEnglishLabPracticeSafe(childId, {
      skillId: "cvc_word_family",
      correct: ok,
      attemptNumber: nextAttempt,
      detailNote: note,
    });
    if (ok) {
      apiClient.recordEnglishLabPracticeSafe(childId, {
        skillId: round.member.word,
        correct: true,
        attemptNumber: nextAttempt,
        detailNote: `phonics_spell:${round.kind}`,
      });
    }
  };

  const handleNext = () => {
    playTapPop();
    setRound(buildSpellRound(round.member.word));
    setTileTray([]);
    setSolved(false);
    setAttempts(0);
    setWrongCh(null);
    setFeedback("");
  };

  const handleSinglePick = (ch: string) => {
    if (solved) return;
    const targetCh = round.kind === "onset" ? round.member.word[0] : round.member.word[1];
    const nextAttempt = attempts + 1;
    setAttempts(nextAttempt);
    if (ch === targetCh) {
      playSuccessChime();
      setSolved(true);
      setWrongCh(null);
      setFeedback(`拼对啦！${round.member.word.split("").join(" - ")} → ${round.member.word}!`);
      onStarEarned();
      recordResult(true, `spell_${round.kind}_${round.member.word}`, nextAttempt);
      void speakSequence([
        { text: getLetterPhonemeTts(ch), lang: "en-US", style: "phonics_clear" },
        { text: round.member.word, lang: "en-US", style: "phonics_clear" },
      ]);
    } else {
      playGentleNudge();
      setWrongCh(ch);
      setFeedback("再点喇叭听一遍这个音，试着换一个字母磁贴！");
      recordResult(false, `miss_spell_${round.kind}_${round.member.word}`, nextAttempt);
      void speakText(round.member.word, "en-US", { style: "phonics_clear" });
    }
  };

  const handleTilePick = (ch: string) => {
    if (solved || tileTray.length >= 3) return;
    playTapPop();
    void speakText(getLetterPhonemeTts(ch), "en-US", { style: "phonics_clear" });
    const next = [...tileTray, ch];
    setTileTray(next);
    if (next.length < 3) return;
    const nextAttempt = attempts + 1;
    setAttempts(nextAttempt);
    if (next.join("") === round.member.word) {
      playSuccessChime();
      setSolved(true);
      setFeedback(`三格拼读满分！${round.member.word}!`);
      onStarEarned();
      recordResult(true, `spell_tiles_${round.member.word}`, nextAttempt);
      void speakText(`Awesome! ${round.member.word}!`, "en-US", { style: "phonics_clear" });
    } else {
      playGentleNudge();
      setFeedback(`拼成了 ${next.join("")}，再听一遍重新排一排～`);
      recordResult(false, `miss_spell_tiles_${round.member.word}`, nextAttempt);
      window.setTimeout(() => setTileTray([]), 650);
    }
  };

  if (mode === "advanced") {
    return <PhonicsAdvancedPanel />;
  }

  const [c1, v, c2] = round.member.word.split("");
  return (
    <div className="flex w-full max-w-xl flex-col items-center gap-4 rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-center gap-2">
        <span className="rounded-full bg-[#FEF6E0] px-3.5 py-1 text-xs font-extrabold text-[#7D520A]">
          {round.kind === "onset"
            ? "听音补首音"
            : round.kind === "vowel"
              ? "听音补中间短元音"
              : "三格音素磁贴拼全词"}
        </span>
        <button
          type="button"
          onClick={() => void speakText(round.member.word, "en-US", { style: "phonics_clear" })}
          className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#2B241E] bg-[#F6D58E] px-4 py-1 text-xs font-extrabold"
        >
          <Volume2 className="h-4 w-4" /> 再听一遍单词
        </button>
      </div>

      <div className="relative">
        <TokenIllustration iconKey={round.member.iconKey} size={96} />
        {round.member.badgeEmoji && (
          <span className="absolute -bottom-1 -right-2 text-2xl" aria-hidden="true">
            {round.member.badgeEmoji}
          </span>
        )}
      </div>

      <div className="flex items-center gap-2">
        {round.kind === "tiles" ? (
          [0, 1, 2].map((slot) => (
            <button
              key={slot}
              type="button"
              onClick={() => {
                if (!solved && tileTray[slot]) {
                  setTileTray((prev) => prev.filter((_, i) => i !== slot));
                }
              }}
              className="flex h-16 w-16 items-center justify-center rounded-2xl border-2 border-dashed border-[#2B241E]/40 bg-[#FAF6EE] text-3xl font-extrabold text-[#2B241E]"
            >
              {solved ? round.member.word[slot] : (tileTray[slot] ?? "_")}
            </button>
          ))
        ) : (
          <>
            <span className={`flex h-16 w-16 items-center justify-center rounded-2xl border-2 text-3xl font-extrabold ${round.kind === "onset" && !solved ? "border-dashed border-[#D96B43] bg-[#FFF5EE] text-[#D96B43]" : "border-[#2B241E] bg-white"}`}>
              {round.kind === "onset" && !solved ? "?" : c1}
            </span>
            <span className={`flex h-16 w-16 items-center justify-center rounded-2xl border-2 text-3xl font-extrabold ${round.kind === "vowel" && !solved ? "border-dashed border-[#D96B43] bg-[#FFF5EE] text-[#D96B43]" : "border-[#2B241E] bg-white"}`}>
              {round.kind === "vowel" && !solved ? "?" : v}
            </span>
            <span className="flex h-16 w-16 items-center justify-center rounded-2xl border-2 border-[#2B241E] bg-white text-3xl font-extrabold">
              {c2}
            </span>
          </>
        )}
      </div>

      <div className="flex flex-wrap justify-center gap-2.5">
        {round.choices.map((ch, idx) => (
          <button
            key={`${ch}-${idx}`}
            type="button"
            disabled={solved}
            onClick={() => (round.kind === "tiles" ? handleTilePick(ch) : handleSinglePick(ch))}
            className={`flex h-14 min-w-[56px] items-center justify-center rounded-2xl border-2 px-4 text-2xl font-extrabold transition ${
              wrongCh === ch
                ? "animate-shake border-[#D96B43] bg-[#FFF5EE] text-[#D96B43]"
                : "border-[#2B241E] bg-[#FAF6EE] hover:bg-[#F6D58E]"
            }`}
          >
            {ch}
          </button>
        ))}
      </div>

      {feedback && (
        <p className={`rounded-xl px-4 py-2 text-center text-sm font-extrabold ${solved ? "bg-[#EBF7F0] text-[#225C3E]" : "bg-[#FFF5EE] text-[#9C441F]"}`}>
          {feedback}
        </p>
      )}

      {solved && (
        <button
          type="button"
          onClick={handleNext}
          className="animate-pop inline-flex items-center gap-1.5 rounded-full border-2 border-[#2B241E] bg-[#388660] px-7 py-2.5 text-sm font-extrabold text-white"
        >
          <Sparkles className="h-4 w-4" /> 下一题听音拼词 →
        </button>
      )}
    </div>
  );
}
