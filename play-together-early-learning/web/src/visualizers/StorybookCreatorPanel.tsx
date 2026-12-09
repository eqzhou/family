import { Mic, RefreshCw, SlidersHorizontal, Sparkles, Wand2 } from "lucide-react";
import { type ReactElement, useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  ONE_SENTENCE_INSPIRATIONS,
  STORYBOOK_PROTAGONISTS,
  STORYBOOK_SETTINGS,
  STORYBOOK_THEMES,
} from "../data/storybookTemplates";
import {
  getStorybookDraft,
  MAX_STORY_IDEA_LENGTH,
  type StorybookCreateDraft,
  subscribeDraft,
  updateStorybookDraft,
} from "../services/storybookDraft";
import { canUseMicrophone, recordAndTranscribe } from "../speech/speechBridge";
import { StorybookTemplatePicker } from "./StorybookTemplatePicker";

interface Props {
  childId: string;
  creating: boolean;
  errorMsg: string;
  onSubmit: (draft: StorybookCreateDraft) => void;
}

export function StorybookCreatorPanel({ childId, creating, errorMsg, onSubmit }: Props): ReactElement {
  const draft = useSyncExternalStore(subscribeDraft, () => getStorybookDraft(childId));
  const { customIdea, protagonist, setting, theme } = draft;
  const [storageFailed, setStorageFailed] = useState(false);
  const [showTemplates, setShowTemplates] = useState(Boolean(protagonist || setting || theme));
  const [ideaOffset, setIdeaOffset] = useState<number>(0);
  const [localHint, setLocalHint] = useState<string>("");
  const [recording, setRecording] = useState<boolean>(false);
  const mountedRef = useRef<boolean>(true);
  const recordAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      recordAbortRef.current?.abort();
    };
  }, []);

  const selectedHero = STORYBOOK_PROTAGONISTS.find((p) => p.id === protagonist);
  const selectedSetting = STORYBOOK_SETTINGS.find((s) => s.id === setting);
  const selectedTags = [selectedHero?.label, selectedSetting?.label, theme].filter(
    (v): v is string => Boolean(v),
  );
  const hasTemplate = selectedTags.length > 0;
  const hasIdea = customIdea.trim().length > 0;
  const visibleIdeas = Array.from(
    { length: 4 },
    (_, i) => ONE_SENTENCE_INSPIRATIONS[(ideaOffset + i) % ONE_SENTENCE_INSPIRATIONS.length],
  );

  const ideaLength = Array.from(customIdea.trim()).length;
  const tooLong = ideaLength > MAX_STORY_IDEA_LENGTH;

  const changeDraft = (patch: Partial<StorybookCreateDraft>) => {
    setStorageFailed(!updateStorybookDraft(childId, patch));
    setLocalHint("");
  };

  const handleRandomTemplate = () => {
    setLocalHint("");
    const p = STORYBOOK_PROTAGONISTS[Math.floor(Math.random() * STORYBOOK_PROTAGONISTS.length)];
    const s = STORYBOOK_SETTINGS[Math.floor(Math.random() * STORYBOOK_SETTINGS.length)];
    const t = STORYBOOK_THEMES[Math.floor(Math.random() * STORYBOOK_THEMES.length)];
    changeDraft({ protagonist: p.id, setting: s.id, theme: t });
    setShowTemplates(true);
  };

  const handleVoiceIdea = async () => {
    if (recording || creating) return;
    const controller = new AbortController();
    recordAbortRef.current = controller;
    setRecording(true);
    setLocalHint("正在听你说故事想法（中文或英文都可以）...");
    try {
      const text = await recordAndTranscribe(4000, { language: null, signal: controller.signal });
      if (!mountedRef.current || controller.signal.aborted) return;
      if (text) {
        const previous = getStorybookDraft(childId).customIdea.trim();
        changeDraft({ customIdea: previous ? `${previous}，${text}` : text });
      } else {
        setLocalHint("没听清声音，可以再试一次或直接打字输入一句话哦！");
      }
    } finally {
      if (recordAbortRef.current === controller) recordAbortRef.current = null;
      if (mountedRef.current) setRecording(false);
    }
  };

  const handleSubmit = () => {
    if (creating || recording || tooLong) return;
    if (!hasIdea && !hasTemplate) {
      setLocalHint("请先写一句故事想法，点一条灵感，或展开下方挑选一个绘本模板哦！");
      return;
    }
    setLocalHint("");
    onSubmit(draft);
  };

  return (
    <fieldset disabled={creating} className="paper-card min-w-0 flex flex-col gap-5 rounded-3xl p-5 sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-[#2B241E] sm:text-2xl">
            AI 绘画故事屋 · 一句话生成完整绘本
          </h2>
          <p className="mt-1 text-xs font-semibold text-[#68594B] sm:text-sm">
            直接写一句话让大模型原创编剧并手绘全书，也可按需搭配主角、场景和主题模板
          </p>
        </div>

        <div className="flex rounded-2xl border border-[#2B241E]/20 bg-[#FAF6EE] p-1 text-xs font-extrabold">
          <button
            type="button"
            onClick={() => setShowTemplates(false)}
            className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 transition ${
              !showTemplates ? "bg-[#F6D58E] text-[#2B241E]" : "text-[#68594B]"
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" /> 一句话生成
          </button>
          <button
            type="button"
            onClick={() => setShowTemplates(true)}
            className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 transition ${
              showTemplates ? "bg-[#F6D58E] text-[#2B241E]" : "text-[#68594B]"
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            模板可选{selectedTags.length > 0 ? ` (${selectedTags.length})` : ""}
          </button>
        </div>
      </div>

      <div className="space-y-3 rounded-2xl border border-[#2B241E]/12 bg-[#FAF6EE] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor="storybook-idea-input" className="text-sm font-extrabold text-[#2B241E]">
            {hasTemplate ? "补充一句故事想法（可选，将与模板融合）" : "用一句话说出你想画的故事"}
          </label>
          <div className="flex items-center gap-2">
            {canUseMicrophone() && (
              <button
                type="button"
                disabled={recording || creating}
                onClick={() => void handleVoiceIdea()}
                className="tactile-btn inline-flex items-center gap-1 rounded-full border-[#2B241E]/25 bg-[#EBF3FA] px-3 py-1 text-xs font-extrabold text-[#204E7A] disabled:opacity-55"
              >
                <Mic className="h-3.5 w-3.5" />
                {recording ? "聆听中..." : "语音说故事"}
              </button>
            )}
            <button
              type="button"
              onClick={() => setIdeaOffset((n) => (n + 4) % ONE_SENTENCE_INSPIRATIONS.length)}
              className="inline-flex items-center gap-1 rounded-full border border-[#2B241E]/20 bg-[#FFFDF8] px-3 py-1 text-xs font-bold text-[#68594B] hover:bg-[#FFF9EB]"
            >
              <RefreshCw className="h-3 w-3" /> 换一批灵感
            </button>
          </div>
        </div>

        <textarea
          id="storybook-idea-input"
          rows={3}
          value={customIdea}
          aria-invalid={tooLong}
          aria-describedby={tooLong ? "storybook-idea-limit" : undefined}
          onChange={(e) => changeDraft({ customIdea: e.target.value })}
          onKeyDown={(e) => {
            if (!e.nativeEvent.isComposing && e.nativeEvent.keyCode !== 229 && (e.metaKey || e.ctrlKey) && e.key === "Enter") {
              e.preventDefault();
              handleSubmit();
            }
          }}
          placeholder="写一句话就够啦！例如：一只怕黑的小刺猬，坐着热气球给月亮送草莓蛋糕（也支持粘贴完整故事，AI 自动拆为 3–10 页并逐页绘制水彩插画）"
          className="w-full rounded-2xl border-2 border-[#D96B43]/35 bg-white px-4 py-3 text-sm font-semibold leading-relaxed text-[#2B241E] focus:border-[#D96B43] focus:outline-none"
        />

        {tooLong && (
          <p id="storybook-idea-limit" role="alert" className="text-sm font-bold text-[#9C441F]">
            故事想法最多 {MAX_STORY_IDEA_LENGTH} 字，请删减 {ideaLength - MAX_STORY_IDEA_LENGTH} 字后再生成。
          </p>
        )}
        {storageFailed && <p role="status">此浏览器暂时无法保存草稿，刷新前请先复制故事想法。</p>}

        <div className="flex flex-wrap gap-1.5">
          {visibleIdeas.map((idea) => (
            <button
              key={idea}
              type="button"
              onClick={() => changeDraft({ customIdea: idea })}
              className={`rounded-full border px-3 py-1 text-left text-xs font-bold transition ${
                customIdea.trim() === idea
                  ? "border-[#D96B43] bg-[#FFF5EE] text-[#9C441F]"
                  : "border-[#2B241E]/15 bg-[#FFFDF8] text-[#5C4E41] hover:border-[#D96B43]/45 hover:bg-[#FFF9EB]"
              }`}
            >
              “{idea}”
            </button>
          ))}
        </div>

        {hasIdea && !hasTemplate && (
          <p className="inline-flex items-center gap-1.5 rounded-xl bg-[#EBF7F0] px-3 py-1.5 text-xs font-bold text-[#225C3E]">
            <Sparkles className="h-3.5 w-3.5 shrink-0" />
            纯一句话原创模式：大模型将完全围绕这句话设计主角形象、场景世界与全书水彩插画
          </p>
        )}
      </div>

      <StorybookTemplatePicker
        open={showTemplates}
        protagonist={protagonist}
        setting={setting}
        theme={theme}
        selectedTags={selectedTags}
        onToggleOpen={() => setShowTemplates((v) => !v)}
        onToggleProtagonist={(id) => changeDraft({ protagonist: protagonist === id ? "" : id })}
        onToggleSetting={(id) => changeDraft({ setting: setting === id ? "" : id })}
        onToggleTheme={(t) => changeDraft({ theme: theme === t ? "" : t })}
        onClear={() => changeDraft({ protagonist: "", setting: "", theme: "" })}
        onRandomize={handleRandomTemplate}
      />

      {(errorMsg || localHint) && (
        <p className="rounded-xl bg-[#FFF5EE] px-4 py-2.5 text-sm font-bold text-[#D96B43]">
          {errorMsg || localHint}
        </p>
      )}

      <button
        type="button"
        disabled={creating || recording || tooLong}
        onClick={handleSubmit}
        className="tactile-btn inline-flex items-center justify-center gap-2 self-center rounded-full border-[#2B241E] bg-[#D96B43] px-8 py-3.5 text-base font-extrabold text-white shadow-[0_4px_14px_rgba(217,107,67,0.28)] hover:bg-[#C95C34] disabled:opacity-60"
      >
        <Wand2 className="h-5 w-5" />
        {creating
          ? "正在编写故事和分镜…"
          : hasIdea && !hasTemplate
            ? "一句话生成完整水彩绘本！"
            : "智能拆页生成水彩绘本故事！"}
      </button>
    </fieldset>
  );
}
