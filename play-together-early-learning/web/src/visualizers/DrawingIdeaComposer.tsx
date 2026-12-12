import { Mic, Volume2 } from "lucide-react";
import type { ReactElement } from "react";
import { canUseMicrophone, speakText } from "../speech/speechBridge";

export const DRAWING_NUMBERS = ["one", "two", "three", "four"] as const;
export const DRAWING_COLORS = ["yellow", "red", "blue", "green", "pink", "purple"] as const;
export const DRAWING_NOUNS = ["duck", "rabbit", "cat", "bear", "dog", "frog", "star"] as const;
export const DRAWING_SCENES = [
  "by a sunny pond",
  "in a flower garden",
  "under a rainbow",
  "on a soft cloud",
] as const;

interface Props {
  studioMode: "sketch" | "prompt";
  numWord: string;
  colorWord: string;
  nounWord: string;
  scenePhrase: string;
  customIdea: string;
  blockSentence: string;
  activeSentence: string;
  recording: boolean;
  painting: boolean;
  onChangeNum: (val: string) => void;
  onChangeColor: (val: string) => void;
  onChangeNoun: (val: string) => void;
  onChangeScene: (val: string) => void;
  onChangeCustomIdea: (val: string) => void;
  onVoiceDescribe: () => void;
}

export function DrawingIdeaComposer({
  studioMode,
  numWord,
  colorWord,
  nounWord,
  scenePhrase,
  customIdea,
  blockSentence,
  activeSentence,
  recording,
  painting,
  onChangeNum,
  onChangeColor,
  onChangeNoun,
  onChangeScene,
  onChangeCustomIdea,
  onVoiceDescribe,
}: Props): ReactElement {
  const groups = [
    [DRAWING_NUMBERS, numWord, onChangeNum],
    [DRAWING_COLORS, colorWord, onChangeColor],
    [DRAWING_NOUNS, nounWord, onChangeNoun],
    [DRAWING_SCENES, scenePhrase, onChangeScene],
  ] as const;

  return (
    <div className="space-y-3 rounded-2xl bg-[#FAF6EE] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-extrabold text-[#2B241E]">
          {studioMode === "sketch"
            ? "第 2 步：给你的画配一句英文或中文奇思妙想"
            : "点选英文词块或输入任意画面想法"}
        </span>
        <button
          type="button"
          onClick={() =>
            void speakText(
              activeSentence,
              /[\u4e00-\u9fff]/.test(activeSentence) ? "zh-CN" : "en-US",
            )
          }
          className="inline-flex items-center gap-1.5 rounded-full border border-[#2B241E] bg-[#F6D58E] px-3.5 py-1 text-xs font-extrabold"
        >
          <Volume2 className="h-4 w-4" /> 朗读想法
        </button>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {groups.map(([options, current, setter]) =>
          options.map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => {
                onChangeCustomIdea("");
                setter(opt);
                void speakText(opt, "en-US");
              }}
              className={`rounded-lg border border-[#2B241E] px-2.5 py-1 text-xs font-extrabold ${
                !customIdea && current === opt ? "bg-[#F6D58E]" : "bg-white"
              }`}
            >
              {opt}
            </button>
          )),
        )}
      </div>

      <div className="flex flex-wrap gap-2 pt-1">
        <input
          type="text"
          value={customIdea}
          onChange={(e) => onChangeCustomIdea(e.target.value)}
          placeholder={`也可自由输入中/英文想法（默认：${blockSentence}）`}
          className="min-w-[220px] flex-1 rounded-xl border-2 border-[#2B241E]/30 bg-white px-3.5 py-2 text-sm font-semibold"
        />
        {canUseMicrophone() && (
          <button
            type="button"
            disabled={recording || painting}
            onClick={onVoiceDescribe}
            className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#2B241E] bg-[#EBF3FA] px-3.5 py-2 text-xs font-extrabold"
          >
            <Mic className="h-4 w-4 text-[#2F72B0]" />
            {recording ? "聆听中..." : "语音说想法"}
          </button>
        )}
      </div>
    </div>
  );
}
