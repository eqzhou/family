import { Mic, MoonStar, Sparkles, Square } from "lucide-react";
import { type ReactElement, useEffect, useRef, useState } from "react";
import {
  type ManualRecordingSession,
  startManualRecording,
  transcribeAudioBlob,
} from "../speech/manualRecorder";
import { canUseMicrophone } from "../speech/speechBridge";
import type { BedtimeMood, BedtimeSeries, BedtimeSootheTheme } from "../types/api";
import { TokenIllustration } from "./SvgIcons";

export interface BedtimeCreateInput {
  seriesId: string;
  dayMemory: string;
  mood: BedtimeMood;
  sootheTheme: string;
  freeformIdea: string;
  generateCover: boolean;
}

interface Props {
  seriesCatalog: BedtimeSeries[];
  sootheThemes: BedtimeSootheTheme[];
  initialDayMemory?: string;
  creating: boolean;
  errorMsg: string;
  onCreate: (input: BedtimeCreateInput) => void;
}

const MOOD_OPTIONS: Array<{ id: BedtimeMood; label: string }> = [
  { id: "calm", label: "温柔安静" },
  { id: "cozy", label: "暖暖被窝" },
  { id: "dreamy", label: "星空梦境" },
  { id: "lullaby", label: "摇篮轻语" },
];

export function BedtimeComposerCard({
  seriesCatalog,
  sootheThemes,
  initialDayMemory = "",
  creating,
  errorMsg,
  onCreate,
}: Props): ReactElement {
  const [selectedId, setSelectedId] = useState<string>(seriesCatalog[0]?.id ?? "moon_bunny");
  const [sootheTheme, setSootheTheme] = useState("");
  const [mood, setMood] = useState<BedtimeMood>("calm");
  const [dayMemory, setDayMemory] = useState(() => initialDayMemory.slice(0, 120));
  const [freeformIdea, setFreeformIdea] = useState("");
  const [generateCover, setGenerateCover] = useState(false);
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const sessionRef = useRef<ManualRecordingSession | null>(null);
  const startingRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    if (initialDayMemory.trim()) setDayMemory(initialDayMemory.trim().slice(0, 120));
  }, [initialDayMemory]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      sessionRef.current?.cancel();
      sessionRef.current = null;
    };
  }, []);

  const activeSeries =
    seriesCatalog.find((item) => item.id === selectedId) ?? seriesCatalog[0] ?? null;

  const applyVoiceBlob = async (blob: Blob | null) => {
    if (!blob) return;
    setTranscribing(true);
    try {
      const text = await transcribeAudioBlob(blob, "zh");
      if (text) setDayMemory((prev) => (prev.trim() ? `${prev.trim()}，${text}` : text).slice(0, 120));
    } finally {
      setTranscribing(false);
    }
  };

  const handleToggleVoice = async () => {
    if (creating || transcribing) return;
    if (recording && sessionRef.current) {
      setRecording(false);
      const blob = await sessionRef.current.stop();
      sessionRef.current = null;
      await applyVoiceBlob(blob);
      return;
    }
    if (startingRef.current || sessionRef.current) return;
    startingRef.current = true;
    let session: ManualRecordingSession | null = null;
    try {
      session = await startManualRecording({
        maxDurationMs: 20_000,
        onAutoStop: (blob) => {
          sessionRef.current = null;
          if (mountedRef.current) setRecording(false);
          void applyVoiceBlob(blob);
        },
      });
    } finally {
      startingRef.current = false;
    }
    if (!session) return;
    if (!mountedRef.current) {
      session.cancel();
      return;
    }
    sessionRef.current = session;
    setRecording(true);
  };

  return (
    <section className="flex flex-col gap-4 rounded-3xl border border-[#F4C97A]/25 bg-[#1E2235] p-5 text-[#F5EAD6] shadow-lg">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MoonStar className="h-5 w-5 text-[#F4C97A]" />
          <h3 className="text-base font-extrabold">定制今晚的晚安新番（连载记忆续写）</h3>
        </div>
        <span className="rounded-full bg-[#F4C97A]/15 px-2.5 py-0.5 text-[11px] font-bold text-[#F4C97A]">
          低刺激哄睡节奏
        </span>
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {seriesCatalog.map((series) => {
          const picked = series.id === selectedId;
          return (
            <button
              key={series.id}
              type="button"
              disabled={creating}
              onClick={() => setSelectedId(series.id)}
              className={`flex items-center gap-3 rounded-2xl border p-3 text-left transition ${
                picked
                  ? "border-[#F4C97A] bg-[#2B3049] shadow-[0_0_0_1px_rgba(244,201,122,0.4)]"
                  : "border-white/10 bg-[#171A2B] hover:border-[#F4C97A]/40"
              }`}
            >
              <TokenIllustration iconKey={series.icon_key} size={44} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-extrabold text-[#F9EEDB]">{series.title_zh}</p>
                <p className="mt-0.5 line-clamp-2 text-[11px] font-medium text-[#B8B4C9]">
                  {series.tagline_zh}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {sootheThemes.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="font-bold text-[#B8B4C9]">情绪安抚 / 自由主题（可选）：</span>
          {sootheThemes.map((t) => {
            const active = sootheTheme === t.id;
            return (
              <button
                key={t.id}
                type="button"
                aria-pressed={active}
                disabled={creating}
                onClick={() => setSootheTheme(active ? "" : t.id)}
                className={`rounded-full border px-3 py-1 font-bold transition ${
                  active
                    ? "border-[#F4C97A] bg-[#F4C97A] text-[#181A24]"
                    : "border-white/15 bg-[#141724] text-[#D9D2C5] hover:border-[#F4C97A]/40"
                }`}
              >
                {t.emoji} {t.label_zh}
              </button>
            );
          })}
        </div>
      )}

      {sootheTheme === "freeform" && (
        <input
          type="text"
          maxLength={180}
          disabled={creating}
          value={freeformIdea}
          onChange={(e) => setFreeformIdea(e.target.value)}
          placeholder="写一句自由晚安想法，例如：小火车慢慢开过牛奶色的星星桥去睡觉"
          className="w-full rounded-xl border border-[#F4C97A]/40 bg-[#141724] px-3.5 py-2 text-sm font-semibold text-[#F9EEDB]"
        />
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex-1 text-xs font-bold text-[#D9D2C5]">
          融入今天的小回忆（可选，可点右侧语音录入）
          <div className="mt-1.5 flex items-center gap-2">
            <input
              type="text"
              maxLength={120}
              disabled={creating}
              value={dayMemory}
              onChange={(e) => setDayMemory(e.target.value)}
              placeholder={activeSeries ? `例如：和${activeSeries.protagonist_zh}分享今天开心的事` : ""}
              className="flex-1 rounded-xl border border-white/15 bg-[#141724] px-3.5 py-2 text-sm font-semibold text-[#F9EEDB] placeholder:text-[#7D7B91]"
            />
            {canUseMicrophone() && (
              <button
                type="button"
                disabled={creating || transcribing}
                onClick={() => void handleToggleVoice()}
                className={`inline-flex shrink-0 items-center gap-1 rounded-xl border px-3 py-2 text-xs font-extrabold ${
                  recording
                    ? "border-[#D96B43] bg-[#D96B43] text-white"
                    : "border-white/15 bg-[#242942] text-[#F4C97A]"
                }`}
              >
                {recording ? <Square className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                {transcribing ? "转写中" : recording ? "停止" : "语音"}
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {MOOD_OPTIONS.map((item) => (
            <button
              key={item.id}
              type="button"
              disabled={creating}
              onClick={() => setMood(item.id)}
              className={`rounded-full px-3 py-1.5 text-xs font-bold transition ${
                mood === item.id
                  ? "bg-[#F4C97A] text-[#181A24]"
                  : "border border-white/15 bg-[#141724] text-[#C8C3D4]"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-[#D9D2C5]">
        <input
          type="checkbox"
          checked={generateCover}
          onChange={(e) => setGenerateCover(e.target.checked)}
          className="h-4 w-4 accent-[#F4C97A]"
        />
        生成 1 张暗调低饱和星空封面（仅耗 1 次 AI 生图，柔光不刺眼）
      </label>

      {errorMsg && (
        <p className="rounded-xl border border-[#E58A63]/50 bg-[#352024] px-3 py-2 text-xs font-bold text-[#F5B091]">
          {errorMsg}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="text-xs font-medium text-[#9F9BB2]">
          {activeSeries ? `🌙 ${activeSeries.lullaby_cue_zh}` : ""}
        </span>
        <button
          type="button"
          disabled={creating || recording || transcribing}
          onClick={() =>
            onCreate({
              seriesId: sootheTheme === "freeform" ? "freeform" : selectedId,
              dayMemory,
              mood,
              sootheTheme,
              freeformIdea,
              generateCover,
            })
          }
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#F4C97A] px-5 py-2 text-sm font-extrabold text-[#181A24] transition hover:bg-[#F8D89B] disabled:opacity-50"
        >
          <Sparkles className="h-4 w-4" />
          {creating ? "月光编织中..." : "生成今晚晚安番"}
        </button>
      </div>
    </section>
  );
}
