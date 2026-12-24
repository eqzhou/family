import { ChevronLeft, ChevronRight, Pause, Play, Repeat, Timer } from "lucide-react";
import { type ReactElement, useEffect, useState } from "react";
import {
  type BedtimeAmbienceMode,
  type BedtimeVoiceId,
  formatSleepCountdown,
} from "../services/bedtimeAudio";
import type { BedtimeLanguageMode, BedtimePlaylistItem } from "../types/api";
import { BedtimeAudioControls } from "./BedtimeAudioControls";

interface Props {
  item: BedtimePlaylistItem;
  pageIdx: number;
  playing: boolean;
  languageMode: BedtimeLanguageMode;
  voice: BedtimeVoiceId;
  speechSpeed: number;
  voiceVolume: number;
  ambience: BedtimeAmbienceMode;
  ambientVolume: number;
  keepAmbienceAfterEnd: boolean;
  repeatSingle: boolean;
  sleepMinutes: number;
  secondsLeft: number | null;
  onPrevPage: () => void;
  onNextPage: () => void;
  onTogglePlay: () => void;
  onToggleRepeat: () => void;
  onChangeLanguage: (mode: BedtimeLanguageMode) => void;
  onChangeVoice: (voice: BedtimeVoiceId) => void;
  onChangeSpeed: (speed: number) => void;
  onChangeVoiceVolume: (vol: number) => void;
  onChangeAmbientVolume: (vol: number) => void;
  onToggleKeepAmbience: () => void;
  onChangeSleepMinutes: (mins: number) => void;
  onChangeAmbience: (mode: BedtimeAmbienceMode) => void;
}

const TIMER_CHOICES = [0, 10, 15, 20, 30] as const;

export function BedtimePlayerStage(props: Props): ReactElement | null {
  const { item, pageIdx, playing, languageMode, sleepMinutes, secondsLeft } = props;
  const page = item.book.pages[pageIdx];
  const coverUrl = page?.image_url ?? item.book.pages[0]?.image_url ?? null;
  const [coverFailed, setCoverFailed] = useState(false);

  useEffect(() => {
    setCoverFailed(false);
  }, [coverUrl]);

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

      {coverUrl && !coverFailed && (
        <img
          src={coverUrl}
          alt={item.book.title_zh}
          onError={() => setCoverFailed(true)}
          className="mx-auto max-h-60 rounded-2xl object-cover opacity-80 brightness-90"
        />
      )}

      <div className="rounded-2xl border border-[#F4C97A]/15 bg-[#141724] p-4 sm:p-5">
        {pageIdx === 0 && item.wind_down_intro_zh && (
          <p className="mb-3 rounded-xl border border-[#F4C97A]/20 bg-[#1B1F31] px-3 py-2 text-xs font-semibold text-[#F4C97A]/90">
            🌙 晚安导语：{item.wind_down_intro_zh}
          </p>
        )}
        <p className="text-base font-bold leading-relaxed text-[#F9EEDB] sm:text-lg">
          {page.chinese_caption}
        </p>
        {page.english_text && languageMode !== "zh" && (
          <p className="mt-2.5 text-sm font-semibold italic text-[#B8C6DF]">{page.english_text}</p>
        )}
        {pageIdx + 1 >= item.page_count && item.goodnight_outro_zh && (
          <p className="mt-3 rounded-xl border border-white/10 bg-[#1B1F31] px-3 py-2 text-xs font-semibold text-[#B8B4C9]">
            ✨ {item.goodnight_outro_zh}
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={pageIdx <= 0}
            onClick={props.onPrevPage}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-[#141724] disabled:opacity-35"
            aria-label="上一页"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={props.onTogglePlay}
            className="inline-flex min-h-10 items-center gap-2 rounded-full bg-[#F4C97A] px-5 py-2 text-sm font-extrabold text-[#181A24]"
          >
            {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            {playing ? "暂停伴读" : "柔声连播入睡"}
          </button>
          <button
            type="button"
            disabled={pageIdx + 1 >= item.page_count}
            onClick={props.onNextPage}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-[#141724] disabled:opacity-35"
            aria-label="下一页"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-pressed={props.repeatSingle}
            onClick={props.onToggleRepeat}
            title="单集循环"
            className={`inline-flex h-10 items-center gap-1 rounded-xl border px-3 text-xs font-bold ${
              props.repeatSingle
                ? "border-[#F4C97A] bg-[#323A5C] text-[#F4C97A]"
                : "border-white/15 bg-[#141724] text-[#9F9BB2]"
            }`}
          >
            <Repeat className="h-3.5 w-3.5" /> 单集循环
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold">
          {([["zh", "纯中文哄睡"], ["bilingual", "双语轻读"], ["en", "纯英文晚安"]] as const).map(
            ([modeId, label]) => (
              <button
                key={modeId}
                type="button"
                aria-pressed={languageMode === modeId}
                onClick={() => props.onChangeLanguage(modeId)}
                className={`min-h-8 rounded-full border px-3 py-1 ${
                  languageMode === modeId
                    ? "border-[#F4C97A]/60 bg-[#323A5C] text-[#F4C97A]"
                    : "border-white/10 bg-[#141724] text-[#B8B4C9]"
                }`}
              >
                {label}
              </button>
            ),
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 border-t border-white/10 pt-3 text-xs">
        <span className="inline-flex items-center gap-1 font-bold text-[#B8B4C9]">
          <Timer className="h-3.5 w-3.5 text-[#F4C97A]" /> 定时关闭：
        </span>
        {TIMER_CHOICES.map((mins) => (
          <button
            key={mins}
            type="button"
            aria-pressed={sleepMinutes === mins}
            onClick={() => props.onChangeSleepMinutes(mins)}
            className={`rounded-full px-3 py-1 font-bold ${
              sleepMinutes === mins ? "bg-[#F4C97A] text-[#181A24]" : "bg-[#141724] text-[#B8B4C9]"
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

      <BedtimeAudioControls
        voice={props.voice}
        speechSpeed={props.speechSpeed}
        voiceVolume={props.voiceVolume}
        ambience={props.ambience}
        ambientVolume={props.ambientVolume}
        keepAmbienceAfterEnd={props.keepAmbienceAfterEnd}
        onChangeVoice={props.onChangeVoice}
        onChangeSpeed={props.onChangeSpeed}
        onChangeVoiceVolume={props.onChangeVoiceVolume}
        onChangeAmbience={props.onChangeAmbience}
        onChangeAmbientVolume={props.onChangeAmbientVolume}
        onToggleKeepAmbience={props.onToggleKeepAmbience}
      />
    </section>
  );
}
