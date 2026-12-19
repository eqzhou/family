import { VolumeX } from "lucide-react";
import type { ReactElement } from "react";
import {
  BEDTIME_AMBIENCE_OPTIONS,
  BEDTIME_VOICES,
  type BedtimeAmbienceMode,
  type BedtimeVoiceId,
} from "../services/bedtimeAudio";

interface Props {
  voice: BedtimeVoiceId;
  speechSpeed: number;
  voiceVolume: number;
  ambience: BedtimeAmbienceMode;
  ambientVolume: number;
  keepAmbienceAfterEnd: boolean;
  onChangeVoice: (voice: BedtimeVoiceId) => void;
  onChangeSpeed: (speed: number) => void;
  onChangeVoiceVolume: (vol: number) => void;
  onChangeAmbience: (mode: BedtimeAmbienceMode) => void;
  onChangeAmbientVolume: (vol: number) => void;
  onToggleKeepAmbience: () => void;
}

export function BedtimeAudioControls(props: Props): ReactElement {
  return (
    <div className="flex flex-col gap-3 border-t border-white/10 pt-3.5 text-xs">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-bold text-[#B8B4C9]">温柔声线：</span>
        {BEDTIME_VOICES.map((v) => (
          <button
            key={v.id}
            type="button"
            aria-pressed={props.voice === v.id}
            onClick={() => props.onChangeVoice(v.id)}
            className={`rounded-full px-3 py-1 font-bold transition ${
              props.voice === v.id
                ? "bg-[#F4C97A] text-[#181A24]"
                : "bg-[#141724] text-[#C8C3D4] hover:bg-[#242942]"
            }`}
          >
            {v.label}
          </button>
        ))}
        <label className="ml-auto flex items-center gap-2 font-bold text-[#B8B4C9]">
          语速 {props.speechSpeed.toFixed(2)}x
          <input
            type="range"
            aria-label="晚安语速"
            min={0.7}
            max={0.95}
            step={0.05}
            value={props.speechSpeed}
            onChange={(e) => props.onChangeSpeed(Number(e.target.value))}
            className="w-24 accent-[#F4C97A]"
          />
        </label>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <label className="flex items-center gap-2 rounded-xl bg-[#141724] px-3 py-2 font-bold text-[#D9D2C5]">
          <span>人声音量</span>
          <input
            type="range"
            aria-label="人声音量"
            min={0}
            max={1}
            step={0.05}
            value={props.voiceVolume}
            onChange={(e) => props.onChangeVoiceVolume(Number(e.target.value))}
            className="flex-1 accent-[#F4C97A]"
          />
          <span className="w-8 text-right">{Math.round(props.voiceVolume * 100)}%</span>
        </label>
        <label className="flex items-center gap-2 rounded-xl bg-[#141724] px-3 py-2 font-bold text-[#D9D2C5]">
          <span>环境音量</span>
          <input
            type="range"
            aria-label="环境音量"
            min={0}
            max={1}
            step={0.05}
            value={props.ambientVolume}
            onChange={(e) => props.onChangeAmbientVolume(Number(e.target.value))}
            className="flex-1 accent-[#88B6E6]"
          />
          <span className="w-8 text-right">{Math.round(props.ambientVolume * 100)}%</span>
        </label>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {BEDTIME_AMBIENCE_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              aria-pressed={props.ambience === opt.id}
              onClick={() => props.onChangeAmbience(props.ambience === opt.id ? "off" : opt.id)}
              className={`rounded-full px-3 py-1 font-bold transition ${
                props.ambience === opt.id
                  ? "bg-[#388660] text-white"
                  : "bg-[#141724] text-[#B8B4C9] hover:bg-[#242942]"
              }`}
            >
              {opt.emoji} {opt.label}
            </button>
          ))}
          {props.ambience !== "off" && (
            <button
              type="button"
              aria-label="关闭环境音"
              onClick={() => props.onChangeAmbience("off")}
              className="flex h-7 w-7 items-center justify-center rounded-full bg-[#141724] text-[#B8B4C9]"
            >
              <VolumeX className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        <label className="inline-flex cursor-pointer items-center gap-1.5 font-bold text-[#C8C3D4]">
          <input
            type="checkbox"
            checked={props.keepAmbienceAfterEnd}
            onChange={props.onToggleKeepAmbience}
            className="h-3.5 w-3.5 accent-[#F4C97A]"
          />
          故事播完继续保留白噪音
        </label>
      </div>
    </div>
  );
}
