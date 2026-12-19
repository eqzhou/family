import { Mic, RefreshCw, SlidersHorizontal, Sparkles, Square, Wand2 } from "lucide-react";
import { type ReactElement, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { DRAWING_STYLES, type DrawingStyleKey } from "../data/drawingCatalog";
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
import {
  type ManualRecordingSession,
  startManualRecording,
  transcribeAudioBlob,
} from "../speech/manualRecorder";
import { canUseMicrophone } from "../speech/speechBridge";
import { StorybookTemplatePicker } from "./StorybookTemplatePicker";

interface Props {
  childId: string;
  childName: string;
  childInterests?: string[];
  creating: boolean;
  errorMsg: string;
  onSubmit: (draft: StorybookCreateDraft) => void;
}

const INTEREST_PROTAGONIST_MAP: Array<{ keys: string[]; id: string; label: string }> = [
  { keys: ["恐龙", "dino"], id: "a friendly baby green dinosaur", label: "好奇小恐龙" },
  { keys: ["兔", "rabbit", "bunny"], id: "a cute pink-eared rabbit", label: "粉耳朵小兔" },
  { keys: ["鸭", "duck"], id: "two fluffy yellow ducklings", label: "两只小黄鸭" },
  { keys: ["熊", "bear"], id: "a cozy brown bear cub", label: "红围巾小熊" },
  { keys: ["猫", "cat"], id: "a cheerful orange kitten", label: "爱笑小橘猫" },
  { keys: ["狗", "dog"], id: "a brave little puppy", label: "勇敢小狗狗" },
];

export function StorybookCreatorPanel({
  childId,
  childName,
  childInterests = [],
  creating,
  errorMsg,
  onSubmit,
}: Props): ReactElement {
  const suggestedHero = INTEREST_PROTAGONIST_MAP.find((item) =>
    childInterests.some((tag) => item.keys.some((kw) => tag.toLowerCase().includes(kw))),
  );
  const draft = useSyncExternalStore(subscribeDraft, () => getStorybookDraft(childId));
  const { customIdea, protagonist, setting, theme } = draft;
  const artStyleKey: DrawingStyleKey = draft.artStyleKey ?? "watercolor";
  const pageCount = draft.pageCount ?? 6;
  const includeChildProfile = Boolean(draft.includeChildProfile);

  const [storageFailed, setStorageFailed] = useState(false);
  const [showTemplates, setShowTemplates] = useState(Boolean(protagonist || setting || theme));
  const [ideaOffset, setIdeaOffset] = useState(0);
  const [localHint, setLocalHint] = useState("");
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const mountedRef = useRef(true);
  const recorderRef = useRef<ManualRecordingSession | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      recorderRef.current?.cancel();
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

  const applyTranscript = async (blob: Blob | null) => {
    if (!blob || !mountedRef.current) return;
    setTranscribing(true);
    try {
      const text = await transcribeAudioBlob(blob, "zh");
      if (!mountedRef.current) return;
      if (text) {
        const previous = getStorybookDraft(childId).customIdea.trim();
        changeDraft({ customIdea: previous ? `${previous}，${text}` : text });
      } else {
        setLocalHint("没听清声音，可以再说一次或直接打字输入哦！");
      }
    } finally {
      if (mountedRef.current) setTranscribing(false);
    }
  };

  const handleToggleVoice = async () => {
    if (creating || transcribing) return;
    if (recording && recorderRef.current) {
      setRecording(false);
      const blob = await recorderRef.current.stop();
      recorderRef.current = null;
      await applyTranscript(blob);
      return;
    }
    if (recorderRef.current) return;
    const session = await startManualRecording({
      maxDurationMs: 30_000,
      onAutoStop: (blob) => {
        recorderRef.current = null;
        if (mountedRef.current) setRecording(false);
        void applyTranscript(blob);
      },
    });
    if (!session) { if (mountedRef.current) setLocalHint("未能开启麦克风，请检查浏览器权限"); return; }
    if (!mountedRef.current) { session.cancel(); return; }
    recorderRef.current = session; setRecording(true);
    setLocalHint("正在录音…讲完再点一次「停止录音」（最长 30 秒）");
  };

  const handleRandomTemplate = () => {
    setLocalHint("");
    const p = STORYBOOK_PROTAGONISTS[Math.floor(Math.random() * STORYBOOK_PROTAGONISTS.length)];
    const s = STORYBOOK_SETTINGS[Math.floor(Math.random() * STORYBOOK_SETTINGS.length)];
    const t = STORYBOOK_THEMES[Math.floor(Math.random() * STORYBOOK_THEMES.length)];
    changeDraft({ protagonist: p.id, setting: s.id, theme: t });
    setShowTemplates(true);
  };

  const handleSubmit = () => {
    if (creating || recording || transcribing || tooLong) return;
    if (!hasIdea && !hasTemplate) {
      setLocalHint("请先写一句故事想法，点一条灵感，或展开下方挑选一个绘本模板哦！");
      return;
    }
    setLocalHint("");
    onSubmit(draft);
  };

  return (
    <fieldset disabled={creating} className="paper-card flex min-w-0 flex-col gap-4 rounded-3xl p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-[#2B241E] sm:text-2xl">
            AI 绘画故事屋 · 一句话生成完整绘本
          </h2>
          <p className="mt-1 text-xs font-semibold text-[#68594B] sm:text-sm">
            支持 5 种画风、4/6/8 页档、锁角色连戏、亲子共读提问与第 2 集续写
          </p>
        </div>
        <div className="flex rounded-2xl border border-[#2B241E]/20 bg-[#FAF6EE] p-1 text-xs font-extrabold">
          <button
            type="button"
            onClick={() => setShowTemplates(false)}
            className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 ${
              !showTemplates ? "bg-[#F6D58E] text-[#2B241E]" : "text-[#68594B]"
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" /> 一句话生成
          </button>
          <button
            type="button"
            onClick={() => setShowTemplates(true)}
            className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 ${
              showTemplates ? "bg-[#F6D58E] text-[#2B241E]" : "text-[#68594B]"
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" /> 模板可选
            {selectedTags.length > 0 ? ` (${selectedTags.length})` : ""}
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-[#2B241E]/12 bg-[#FAF6EE] px-4 py-3 text-xs font-bold">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[#68594B]">画风：</span>
          {DRAWING_STYLES.map((st) => (
            <button
              key={st.id}
              type="button"
              aria-pressed={artStyleKey === st.id}
              onClick={() => changeDraft({ artStyleKey: st.id })}
              className={`rounded-full border px-2.5 py-1 ${
                artStyleKey === st.id
                  ? "border-[#2B241E] bg-[#D96B43] text-white"
                  : "border-[#2B241E]/25 bg-white text-[#2B241E]"
              }`}
            >
              {st.emoji} {st.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          <span className="text-[#68594B]">页数：</span>
          {([4, 6, 8] as const).map((cnt) => (
            <button
              key={cnt}
              type="button"
              aria-pressed={pageCount === cnt}
              onClick={() => changeDraft({ pageCount: cnt })}
              className={`rounded-full border px-2.5 py-1 ${
                pageCount === cnt
                  ? "border-[#2B241E] bg-[#2B241E] text-white"
                  : "border-[#2B241E]/25 bg-white text-[#2B241E]"
              }`}
            >
              {cnt} 页
            </button>
          ))}
        </div>

        <label className="inline-flex cursor-pointer items-center gap-1.5 text-[#2B241E]">
          <input
            type="checkbox"
            checked={includeChildProfile}
            onChange={(e) => changeDraft({ includeChildProfile: e.target.checked })}
            className="h-4 w-4 accent-[#388660]"
          />
          把「{childName}」昵称与兴趣融入主角
        </label>
        {suggestedHero && protagonist !== suggestedHero.id && (
          <button
            type="button"
            onClick={() => {
              changeDraft({ protagonist: suggestedHero.id });
              setShowTemplates(true);
            }}
            className="rounded-full border border-[#D89216]/45 bg-[#FEF6E0] px-2.5 py-0.5 text-[11px] font-extrabold text-[#7D520A] hover:bg-[#FCE8B2]"
          >
            推荐主角：{suggestedHero.label}
          </button>
        )}
      </div>

      <div className="space-y-3 rounded-2xl border border-[#2B241E]/12 bg-[#FAF6EE] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor="storybook-idea-input" className="text-sm font-extrabold text-[#2B241E]">
            {hasTemplate ? "补充一句故事想法（可选）" : "用一句话说出你想画的故事"}
          </label>
          <div className="flex items-center gap-2">
            {canUseMicrophone() && (
              <button
                type="button"
                disabled={creating || transcribing}
                onClick={() => void handleToggleVoice()}
                className={`tactile-btn inline-flex items-center gap-1 rounded-full border-[#2B241E]/25 px-3 py-1 text-xs font-extrabold ${
                  recording ? "bg-[#D96B43] text-white" : "bg-[#EBF3FA] text-[#204E7A]"
                }`}
              >
                {recording ? <Square className="h-3 w-3" /> : <Mic className="h-3.5 w-3.5" />}
                {transcribing ? "识别中…" : recording ? "停止录音" : "点按语音输入"}
              </button>
            )}
            <button
              type="button"
              onClick={() => setIdeaOffset((n) => (n + 4) % ONE_SENTENCE_INSPIRATIONS.length)}
              className="inline-flex items-center gap-1 rounded-full border border-[#2B241E]/20 bg-[#FFFDF8] px-3 py-1 text-xs font-bold text-[#68594B]"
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
          onChange={(e) => changeDraft({ customIdea: e.target.value })}
          placeholder="写一句话就够啦！例如：一只怕黑的小刺猬，坐着热气球给月亮送草莓蛋糕"
          className="w-full rounded-2xl border-2 border-[#D96B43]/35 bg-white px-4 py-3 text-sm font-semibold leading-relaxed text-[#2B241E] focus:border-[#D96B43] focus:outline-none"
        />
        {tooLong && (
          <p role="alert" className="text-sm font-bold text-[#9C441F]">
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
              className={`rounded-full border px-3 py-1 text-left text-xs font-bold ${
                customIdea.trim() === idea
                  ? "border-[#D96B43] bg-[#FFF5EE] text-[#9C441F]"
                  : "border-[#2B241E]/15 bg-[#FFFDF8] text-[#5C4E41]"
              }`}
            >
              “{idea}”
            </button>
          ))}
        </div>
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
        disabled={creating || recording || transcribing || tooLong}
        onClick={handleSubmit}
        className="tactile-btn inline-flex items-center justify-center gap-2 self-center rounded-full border-[#2B241E] bg-[#D96B43] px-8 py-3.5 text-base font-extrabold text-white shadow-[0_4px_14px_rgba(217,107,67,0.28)] disabled:opacity-60"
      >
        <Wand2 className="h-5 w-5" />
        {creating ? "正在编写故事和分镜…" : "生成完整双语绘本！"}
      </button>
    </fieldset>
  );
}
