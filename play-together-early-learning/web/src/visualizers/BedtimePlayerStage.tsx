import {
  ChevronLeft,
  ChevronRight,
  CloudRain,
  Music,
  Pause,
  Play,
  Timer,
  VolumeX,
} from "lucide-react";
import type { ReactElement } from "react";
import { type BedtimeAmbienceMode, formatSleepCountdown } from "../services/bedtimeAudio";
import type { BedtimeLanguageMode, BedtimePlaylistItem } from "../types/api";

interface Props {
  item: BedtimePlaylistItem;
  pageIdx: number;
  playing: boolean;
  languageMode: BedtimeLanguageMode;
  ambience: BedtimeAmbienceMode;
  sleepMinutes: number;
  secondsLeft: number | null;
  onPrevPage: () => void;
  onNextPage: () => void;
  onTogglePlay: () => void;
  onChangeLanguage: (mode: BedtimeLanguageMode) => void;
  onChangeSleepMinutes: (mins: number) => void;
  onChangeAmbience: (mode: BedtimeAmbienceMode) => void;
}

const TIMER_CHOICES = [0, 10, 15, 20, 30] as const;

export function BedtimePlayerStage({
  item,
  pageIdx,
  playing,
  languageMode,
  ambience,
  sleepMinutes,
  secondsLeft,
  onPrevPage,
  onNextPage,
  onTogglePlay,
  onChangeLanguage,
  onChangeSleepMinutes,
  onChangeAmbience,
}: Props): ReactElement | null {
  const page = item.book.pages[pageIdx];
  if (!page) return null;
  const progressPct = Math.round(((pageIdx + 1) / Math.max(1, item.page_count)) * 100);

  return (
    <section className="relative flex flex-col gap-4 overflow-hidden rounded-3xl border border-white/12 bg-[#1B1F31] p-5 shadow-[0_18px_40px_-20px_rgba(0,0,0,0.65)] sm:p-6">
      <div className="absolute inset-x-0 top-0 h-1 bg-white/8" aria-hidden="true">
        <div
          className="h-full bg-gradient-to-r from-[#F4C97A]/70 to-[#F4C97A] transition-all duration-300"
          style={{ width: `${progressPct}%` }}
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="rounded-full bg-[#F4C97A]/15 px-2.5 py-0.5 text-[11px] font-bold text-[#F4C97A]">
            {item.series_badge_zh}
          </span>
          <h2 className="mt-1 text-lg font-extrabold text-[#F9EEDB] sm:text-xl">
            《{item.book.title_zh}》
          </h2>
        </div>
        <span className="text-xs font-bold text-[#9F9BB2]">
          第 {pageIdx + 1} / {item.page_count} 页
        </span>
      </div>

      {page.image_url && (
        <img
          src={page.image_url}
          alt={item.book.title_zh}
          className="mx-auto max-h-64 rounded-2xl object-cover opacity-85 brightness-90"
        />
      )}

      <div className="rounded-2xl border border-[#F4C97A]/15 bg-[#141724] p-4 sm:p-5">
        <p className="text-base font-bold leading-relaxed text-[#F9EEDB] sm:text-lg">
          {page.chinese_caption}
        </p>
        {page.english_text && languageMode !== "zh" && (
          <p className="mt-2.5 text-sm font-semibold italic text-[#B8C6DF]">{page.english_text}</p>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={pageIdx <= 0}
            onClick={onPrevPage}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-[#141724] transition hover:border-[#F4C97A]/50 disabled:opacity-35"
            aria-label="上一页"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onTogglePlay}
            className="inline-flex min-h-10 items-center gap-2 rounded-full bg-[#F4C97A] px-5 py-2 text-sm font-extrabold text-[#181A24] shadow-[0_6px_18px_-6px_rgba(244,201,122,0.45)] transition hover:bg-[#F8D89B] active:scale-97"
          >
            {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            {playing ? "暂停伴读" : "柔声连播入睡"}
          </button>
          <button
            type="button"
            disabled={pageIdx + 1 >= item.page_count}
            onClick={onNextPage}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-[#141724] transition hover:border-[#F4C97A]/50 disabled:opacity-35"
            aria-label="下一页"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold">
          {(
            [
              ["zh", "纯中文哄睡"],
              ["bilingual", "双语轻读"],
              ["en", "纯英文晚安"],
            ] as const
          ).map(([modeId, label]) => (
            <button
              key={modeId}
              type="button"
              aria-pressed={languageMode === modeId}
              onClick={() => onChangeLanguage(modeId)}
              className={`min-h-9 rounded-full border px-3.5 py-1.5 transition ${
                languageMode === modeId
                  ? "border-[#F4C97A]/60 bg-[#323A5C] text-[#F4C97A]"
                  : "border-white/10 bg-[#141724] text-[#B8B4C9] hover:border-white/25"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3.5 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 font-bold text-[#B8B4C9]">
            <Timer className="h-3.5 w-3.5 text-[#F4C97A]" /> 定时关闭：
          </span>
          {TIMER_CHOICES.map((mins) => (
            <button
              key={mins}
              type="button"
              aria-pressed={sleepMinutes === mins}
              onClick={() => onChangeSleepMinutes(mins)}
              className={`min-h-8 rounded-full px-3 py-1 font-bold transition ${
                sleepMinutes === mins
                  ? "bg-[#F4C97A] text-[#181A24]"
                  : "bg-[#141724] text-[#B8B4C9] hover:bg-[#242942]"
              }`}
            >
              {mins === 0 ? "播完为止" : `${mins}分`}
            </button>
          ))}
          {secondsLeft !== null && (
            <span className="ml-1 font-extrabold text-[#F4C97A]">
              {formatSleepCountdown(secondsLeft)}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            aria-pressed={ambience === "musicbox"}
            onClick={() => onChangeAmbience(ambience === "musicbox" ? "off" : "musicbox")}
            className={`inline-flex min-h-8 items-center gap-1 rounded-full px-3.5 py-1 font-bold transition ${
              ambience === "musicbox"
                ? "bg-[#388660] text-white"
                : "bg-[#141724] text-[#B8B4C9] hover:bg-[#242942]"
            }`}
          >
            <Music className="h-3.5 w-3.5" /> 八音盒
          </button>
          <button
            type="button"
            aria-pressed={ambience === "rain"}
            onClick={() => onChangeAmbience(ambience === "rain" ? "off" : "rain")}
            className={`inline-flex min-h-8 items-center gap-1 rounded-full px-3.5 py-1 font-bold transition ${
              ambience === "rain"
                ? "bg-[#2F72B0] text-white"
                : "bg-[#141724] text-[#B8B4C9] hover:bg-[#242942]"
            }`}
          >
            <CloudRain className="h-3.5 w-3.5" /> 窗外细雨
          </button>
          {ambience !== "off" && (
            <button
              type="button"
              aria-label="关闭轻音乐"
              onClick={() => onChangeAmbience("off")}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-[#141724] text-[#B8B4C9] hover:bg-[#242942]"
            >
              <VolumeX className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
