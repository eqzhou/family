import { Mic, Volume2, X } from "lucide-react";
import type { ReactElement } from "react";
import {
  appendIdeaChip,
  DRAWING_COLOR_CHIPS,
  DRAWING_NOUN_CHIPS,
  DRAWING_NUMBER_CHIPS,
  DRAWING_SCENE_CHIPS,
  DRAWING_STYLES,
  type DrawingStyleKey,
} from "../data/drawingCatalog";
import { canUseMicrophone, speakText } from "../speech/speechBridge";

interface Props {
  studioMode: "sketch" | "prompt";
  numWord: string;
  colorWord: string;
  nounWord: string;
  scenePhrase: string;
  customIdea: string;
  artStyle: DrawingStyleKey;
  blockSentence: string;
  activeSentence: string;
  recording: boolean;
  painting: boolean;
  onChangeNum: (val: string) => void;
  onChangeColor: (val: string) => void;
  onChangeNoun: (val: string) => void;
  onChangeScene: (val: string) => void;
  onChangeCustomIdea: (val: string) => void;
  onChangeArtStyle: (style: DrawingStyleKey) => void;
  onVoiceDescribe: () => void;
}

export function DrawingIdeaComposer({
  studioMode,
  numWord,
  colorWord,
  nounWord,
  scenePhrase,
  customIdea,
  artStyle,
  blockSentence,
  activeSentence,
  recording,
  painting,
  onChangeNum,
  onChangeColor,
  onChangeNoun,
  onChangeScene,
  onChangeCustomIdea,
  onChangeArtStyle,
  onVoiceDescribe,
}: Props): ReactElement {
  const groups = [
    [DRAWING_NUMBER_CHIPS, numWord, onChangeNum],
    [DRAWING_COLOR_CHIPS, colorWord, onChangeColor],
    [DRAWING_NOUN_CHIPS, nounWord, onChangeNoun],
    [DRAWING_SCENE_CHIPS, scenePhrase, onChangeScene],
  ] as const;

  return (
    <div className="space-y-3 rounded-2xl bg-[#FAF6EE] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-extrabold text-[#2B241E]">
          {studioMode === "sketch"
            ? "第 2 步：选画风并配一句中/英文奇思妙想"
            : "选画风、点选英文词块或输入任意画面想法"}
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

      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-xs font-bold text-[#68594B]">变身画风：</span>
        {DRAWING_STYLES.map((st) => (
          <button
            key={st.id}
            type="button"
            aria-pressed={artStyle === st.id}
            title={st.hint}
            onClick={() => onChangeArtStyle(st.id)}
            className={`rounded-full border px-3 py-1 text-xs font-extrabold transition ${
              artStyle === st.id
                ? "border-[#2B241E] bg-[#D96B43] text-white"
                : "border-[#2B241E]/25 bg-white text-[#2B241E] hover:bg-[#FFF5DC]"
            }`}
          >
            {st.emoji} {st.label}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap gap-1.5">
        {groups.map(([options, current, setter]) =>
          options.map((chip) => {
            const active = customIdea.trim()
              ? customIdea.toLowerCase().includes(chip.value.toLowerCase())
              : current === chip.value;
            return (
              <button
                key={chip.value}
                type="button"
                onClick={() => {
                  setter(chip.value);
                  if (customIdea.trim()) {
                    onChangeCustomIdea(appendIdeaChip(customIdea, chip.value));
                  }
                  void speakText(chip.value, "en-US");
                }}
                className={`inline-flex items-center gap-1 rounded-lg border border-[#2B241E]/60 px-2.5 py-1 text-xs font-extrabold transition ${
                  active ? "bg-[#F6D58E] text-[#2B241E]" : "bg-white text-[#2B241E] hover:bg-[#FFF9EB]"
                }`}
              >
                <span aria-hidden="true">{chip.emoji}</span>
                <span>{chip.value}</span>
                <span className="font-semibold text-[#68594B]">{chip.zh}</span>
              </button>
            );
          }),
        )}
      </div>

      <div className="flex flex-wrap gap-2 pt-1">
        <div className="relative min-w-[220px] flex-1">
          <input
            type="text"
            value={customIdea}
            onChange={(e) => onChangeCustomIdea(e.target.value)}
            placeholder={`自由输入中/英文想法（默认：${blockSentence}）`}
            className="w-full rounded-xl border-2 border-[#2B241E]/30 bg-white px-3.5 py-2 pr-8 text-sm font-semibold"
          />
          {customIdea && (
            <button
              type="button"
              aria-label="清空自定义想法"
              onClick={() => onChangeCustomIdea("")}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1 text-[#68594B] hover:bg-[#FAF6EE]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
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
