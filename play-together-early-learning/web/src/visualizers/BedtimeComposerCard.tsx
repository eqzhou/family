import { MoonStar, Sparkles } from "lucide-react";
import { type ReactElement, useState } from "react";
import type { BedtimeMood, BedtimeSeries } from "../types/api";
import { TokenIllustration } from "./SvgIcons";

interface Props {
  seriesCatalog: BedtimeSeries[];
  creating: boolean;
  errorMsg: string;
  onCreate: (seriesId: string, dayMemory: string, mood: BedtimeMood) => void;
}

const MOOD_OPTIONS: Array<{ id: BedtimeMood; label: string }> = [
  { id: "calm", label: "温柔安静" },
  { id: "cozy", label: "暖暖被窝" },
  { id: "dreamy", label: "星空梦境" },
  { id: "lullaby", label: "摇篮轻语" },
];

export function BedtimeComposerCard({
  seriesCatalog,
  creating,
  errorMsg,
  onCreate,
}: Props): ReactElement {
  const [selectedId, setSelectedId] = useState<string>(seriesCatalog[0]?.id ?? "moon_bunny");
  const [mood, setMood] = useState<BedtimeMood>("calm");
  const [dayMemory, setDayMemory] = useState("");

  const activeSeries =
    seriesCatalog.find((item) => item.id === selectedId) ?? seriesCatalog[0] ?? null;

  return (
    <section className="flex flex-col gap-4 rounded-3xl border border-[#F4C97A]/25 bg-[#1E2235] p-5 text-[#F5EAD6] shadow-lg">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MoonStar className="h-5 w-5 text-[#F4C97A]" />
          <h3 className="text-base font-extrabold">定制今晚的晚安新番（自动续写连载）</h3>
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
              <TokenIllustration iconKey={series.icon_key} size={46} />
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

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <label className="flex-1 text-xs font-bold text-[#D9D2C5]">
          融入今天的小回忆（可选，如“今天滑了滑梯、吃了草莓”）
          <input
            type="text"
            maxLength={120}
            disabled={creating}
            value={dayMemory}
            onChange={(e) => setDayMemory(e.target.value)}
            placeholder={activeSeries ? `例如：和${activeSeries.protagonist_zh}分享今天开心的事` : ""}
            className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#141724] px-3.5 py-2 text-sm font-semibold text-[#F9EEDB] placeholder:text-[#7D7B91] focus:border-[#F4C97A] focus:outline-none"
          />
        </label>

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
                  : "border border-white/15 bg-[#141724] text-[#C8C3D4] hover:border-[#F4C97A]/40"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {errorMsg && (
        <p className="rounded-xl border border-[#E58A63]/50 bg-[#352024] px-3 py-2 text-xs font-bold text-[#F5B091]">
          {errorMsg}
        </p>
      )}

      <div className="flex items-center justify-between gap-3">
        <span className="text-xs font-medium text-[#9F9BB2]">
          {activeSeries ? `🌙 ${activeSeries.lullaby_cue_zh}` : ""}
        </span>
        <button
          type="button"
          disabled={creating}
          onClick={() => onCreate(selectedId, dayMemory, mood)}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#F4C97A] px-5 py-2 text-sm font-extrabold text-[#181A24] transition hover:bg-[#F8D89B] disabled:opacity-50"
        >
          <Sparkles className="h-4 w-4" />
          {creating ? "月光编织中..." : "生成今晚晚安番"}
        </button>
      </div>
    </section>
  );
}
