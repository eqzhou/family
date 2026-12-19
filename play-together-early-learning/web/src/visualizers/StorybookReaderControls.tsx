import { type ReactElement } from "react";
import {
  CURATED_NARRATION_VOICES,
  type CuratedNarrationVoice,
  SPEECH_MODE_LABELS,
  SPEECH_SPEED_LABELS,
  type StorybookSpeechMode,
  type StorybookSpeechSpeed,
} from "../services/storybookUi";

interface Props {
  mode: StorybookSpeechMode;
  speed: StorybookSpeechSpeed;
  voice: CuratedNarrationVoice;
  showChinese: boolean;
  autoPlaying: boolean;
  onMode: (mode: StorybookSpeechMode) => void;
  onSpeed: (speed: StorybookSpeechSpeed) => void;
  onVoice: (voice: CuratedNarrationVoice) => void;
  onToggleChinese: () => void;
  onToggleAutoPlay: () => void;
  onPrint: () => void;
  onEdit?: () => void;
  onSequel?: () => void;
  sequelBusy?: boolean;
}

export function StorybookReaderControls(props: Props): ReactElement {
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
      <label>
        朗读音色{" "}
        <select
          aria-label="朗读音色"
          value={props.voice}
          onChange={(event) => props.onVoice(event.target.value as CuratedNarrationVoice)}
          className="rounded-xl border bg-white p-1.5"
        >
          {CURATED_NARRATION_VOICES.map((v) => (
            <option key={v.id} value={v.id}>
              {v.label}
            </option>
          ))}
        </select>
      </label>
      <label>
        朗读模式{" "}
        <select
          aria-label="朗读模式"
          value={props.mode}
          onChange={(event) => props.onMode(event.target.value as StorybookSpeechMode)}
          className="rounded-xl border bg-white p-1.5"
        >
          {Object.entries(SPEECH_MODE_LABELS).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label>
        语速{" "}
        <select
          aria-label="朗读语速"
          value={props.speed}
          onChange={(event) => props.onSpeed(event.target.value as StorybookSpeechSpeed)}
          className="rounded-xl border bg-white p-1.5"
        >
          {Object.entries(SPEECH_SPEED_LABELS).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <button type="button" onClick={props.onToggleChinese} className="rounded-xl border bg-white px-2.5 py-1.5">
        {props.showChinese ? "隐藏中文" : "显示中文"}
      </button>
      <button type="button" onClick={props.onToggleAutoPlay} className="rounded-xl bg-[#388660] px-2.5 py-1.5 text-white">
        {props.autoPlaying ? "停止连播" : "整本自动讲"}
      </button>
      {props.onEdit && (
        <button type="button" onClick={props.onEdit} className="rounded-xl border bg-white px-2.5 py-1.5">
          编辑书稿
        </button>
      )}
      {props.onSequel && (
        <button
          type="button"
          disabled={props.sequelBusy}
          onClick={props.onSequel}
          className="rounded-xl border border-[#D96B43] bg-[#FFF5EE] px-2.5 py-1.5 text-[#9C441F] disabled:opacity-50"
        >
          {props.sequelBusy ? "续写中…" : "编第 2 集"}
        </button>
      )}
      <button type="button" onClick={props.onPrint} className="rounded-xl border bg-white px-2.5 py-1.5">
        A4 打印
      </button>
    </div>
  );
}
