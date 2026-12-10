import { type ReactElement } from "react";
import { SPEECH_MODE_LABELS, SPEECH_SPEED_LABELS, type StorybookSpeechMode, type StorybookSpeechSpeed } from "../services/storybookUi";

interface Props {
  mode: StorybookSpeechMode;
  speed: StorybookSpeechSpeed;
  showChinese: boolean;
  autoPlaying: boolean;
  onMode: (mode: StorybookSpeechMode) => void;
  onSpeed: (speed: StorybookSpeechSpeed) => void;
  onToggleChinese: () => void;
  onToggleAutoPlay: () => void;
  onPrint: () => void;
}

export function StorybookReaderControls(props: Props): ReactElement {
  return <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
    <label>朗读模式 <select aria-label="朗读模式" value={props.mode} onChange={(event) => props.onMode(event.target.value as StorybookSpeechMode)} className="rounded-xl border bg-white p-2">
      {Object.entries(SPEECH_MODE_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
    </select></label>
    <label>语速 <select aria-label="朗读语速" value={props.speed} onChange={(event) => props.onSpeed(event.target.value as StorybookSpeechSpeed)} className="rounded-xl border bg-white p-2">
      {Object.entries(SPEECH_SPEED_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
    </select></label>
    <button type="button" onClick={props.onToggleChinese} className="rounded-xl border p-2">{props.showChinese ? "隐藏中文译文" : "显示中文译文"}</button>
    <button type="button" onClick={props.onToggleAutoPlay} className="rounded-xl bg-[#388660] p-2 text-white">{props.autoPlaying ? "停止连播" : "整本自动讲故事"}</button>
    <button type="button" onClick={props.onPrint} className="rounded-xl border p-2">A4 打印预览 / 打印</button>
  </div>;
}
