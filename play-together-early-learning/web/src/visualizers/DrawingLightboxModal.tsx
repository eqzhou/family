import { BookOpen, Download, Mic, Square, Trash2, Volume2, Wand2, X } from "lucide-react";
import { type ReactElement, useEffect, useRef, useState } from "react";
import { DRAWING_STYLES, type DrawingStyleKey, resolveArtworkStyleBadge } from "../data/drawingCatalog";
import { downloadImage } from "../services/downloadImage";
import { uploadMediaFile } from "../services/mediaApi";
import { type ManualRecordingSession, startManualRecording } from "../speech/manualRecorder";
import { canUseMicrophone, speakText } from "../speech/speechBridge";
import type { EarnedSticker } from "../types/api";

interface Props {
  childId: string;
  art: EarnedSticker;
  onClose: () => void;
  onRestyle: (stickerId: string, style: DrawingStyleKey) => Promise<void>;
  onAudioUpdated: (stickerId: string, mediaId: string | null) => Promise<void>;
  onCreateStorybook?: (idea: string) => void;
}

export function DrawingLightboxModal({
  childId,
  art,
  onClose,
  onRestyle,
  onAudioUpdated,
  onCreateStorybook,
}: Props): ReactElement {
  const [sliderPct, setSliderPct] = useState(50);
  const [nextStyle, setNextStyle] = useState<DrawingStyleKey>("clay");
  const [restyling, setRestyling] = useState(false);
  const [recording, setRecording] = useState(false);
  const [savingAudio, setSavingAudio] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const sessionRef = useRef<ManualRecordingSession | null>(null);
  const startingRef = useRef(false);
  const mountedRef = useRef(true);
  const hasBoth = Boolean(art.image_url && art.sketch_url);
  const activeUrl = art.image_url ?? art.sketch_url ?? "";

  useEffect(() => {
    mountedRef.current = true;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      mountedRef.current = false;
      window.removeEventListener("keydown", onKey);
      sessionRef.current?.cancel();
      sessionRef.current = null;
    };
  }, [onClose]);

  const handleToggleRecord = async () => {
    setErrorMsg("");
    if (recording && sessionRef.current) {
      setRecording(false);
      const blob = await sessionRef.current.stop();
      sessionRef.current = null;
      if (!blob) return;
      setSavingAudio(true);
      try {
        const uploaded = await uploadMediaFile(childId, "audio", blob, "小小画家解说");
        await onAudioUpdated(art.id, uploaded.id);
      } catch (err: unknown) {
        setErrorMsg(err instanceof Error ? err.message : "语音解说保存失败");
      } finally {
        setSavingAudio(false);
      }
      return;
    }

    if (startingRef.current || sessionRef.current) return;
    startingRef.current = true;
    let session: ManualRecordingSession | null = null;
    try {
      session = await startManualRecording({
        maxDurationMs: 5500,
        onAutoStop: async (blob) => {
          sessionRef.current = null;
          if (mountedRef.current) setRecording(false);
          if (!blob) return;
          if (mountedRef.current) setSavingAudio(true);
          try {
            const uploaded = await uploadMediaFile(childId, "audio", blob, "小小画家解说");
            await onAudioUpdated(art.id, uploaded.id);
          } catch (err: unknown) {
            if (mountedRef.current) setErrorMsg(err instanceof Error ? err.message : "语音解说保存失败");
          } finally {
            if (mountedRef.current) setSavingAudio(false);
          }
        },
      });
    } finally {
      startingRef.current = false;
    }
    if (!session) {
      if (mountedRef.current) setErrorMsg("未能开启麦克风，请检查浏览器权限");
      return;
    }
    if (!mountedRef.current) {
      session.cancel();
      return;
    }
    sessionRef.current = session;
    setRecording(true);
  };

  const handleRestyle = async () => {
    if (restyling) return;
    setRestyling(true);
    setErrorMsg("");
    try {
      await onRestyle(art.id, nextStyle);
      onClose();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "换画风重绘失败");
    } finally {
      setRestyling(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="画作详情与对比"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1D1814]/80 p-4 backdrop-blur-xs"
    >
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col gap-4 overflow-y-auto rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-2">
          <div>
            <span className="inline-block rounded-full bg-[#FEF6E0] px-2.5 py-0.5 text-[11px] font-extrabold text-[#7D520A]">
              {resolveArtworkStyleBadge(art.model_used)}
            </span>
            <h3 className="mt-1 flex items-center gap-2 text-lg font-extrabold text-[#2B241E]">
              {art.english_phrase}
              <button
                type="button"
                aria-label="朗读英文"
                onClick={() => void speakText(art.english_phrase, "en-US")}
                className="rounded-full bg-[#EBF7F0] p-1.5 text-[#388660]"
              >
                <Volume2 className="h-4 w-4" />
              </button>
            </h3>
          </div>
          <button
            type="button"
            aria-label="关闭大图"
            onClick={onClose}
            className="rounded-full border border-[#2B241E]/20 p-2 hover:bg-[#FAF6EE]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {hasBoth ? (
          <div className="space-y-2">
            <div className="relative mx-auto aspect-square w-full max-w-[440px] overflow-hidden rounded-2xl border-2 border-[#2B241E]/20 bg-[#FAF6EE]">
              <img
                src={art.image_url ?? ""}
                alt={art.english_phrase}
                className="absolute inset-0 h-full w-full object-cover"
              />
              <img
                src={art.sketch_url ?? ""}
                alt="手绘原稿"
                className="absolute inset-0 h-full w-full object-cover"
                style={{ clipPath: `inset(0 ${100 - sliderPct}% 0 0)` }}
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 w-0.5 bg-[#FFFDF8] shadow-[0_0_6px_rgba(0,0,0,0.65)]"
                style={{ left: `${sliderPct}%` }}
              />
              <span className="absolute left-2.5 top-2.5 rounded-full bg-black/55 px-2 py-0.5 text-[11px] font-bold text-white">
                原稿
              </span>
              <span className="absolute right-2.5 top-2.5 rounded-full bg-black/55 px-2 py-0.5 text-[11px] font-bold text-white">
                AI 成品
              </span>
            </div>
            <label className="mx-auto flex max-w-[440px] items-center gap-2 text-xs font-bold text-[#68594B]">
              拖动对比原稿 ↔ 成品
              <input
                type="range"
                min={0}
                max={100}
                value={sliderPct}
                onChange={(e) => setSliderPct(Number(e.target.value))}
                className="flex-1 accent-[#D96B43]"
              />
            </label>
          </div>
        ) : (
          activeUrl && (
            <img
              src={activeUrl}
              alt={art.english_phrase}
              className="mx-auto aspect-square w-full max-w-[420px] rounded-2xl border border-[#2B241E]/20 object-cover"
            />
          )
        )}

        <div className="space-y-2 rounded-2xl bg-[#FAF6EE] p-3.5 text-xs font-bold">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[#2B241E]">🎙️ 小小画家语音解说（最长 5 秒）</span>
            <div className="flex items-center gap-2">
              {canUseMicrophone() && (
                <button
                  type="button"
                  disabled={savingAudio}
                  onClick={() => void handleToggleRecord()}
                  className={`inline-flex items-center gap-1 rounded-full border border-[#2B241E] px-3 py-1 ${
                    recording ? "bg-[#D96B43] text-white" : "bg-[#EBF3FA] text-[#204E7A]"
                  }`}
                >
                  {recording ? <Square className="h-3 w-3" /> : <Mic className="h-3 w-3" />}
                  {savingAudio ? "保存中…" : recording ? "停止保存" : art.audio_url ? "重新录制" : "录 5 秒解说"}
                </button>
              )}
              {art.audio_url && (
                <button
                  type="button"
                  disabled={savingAudio}
                  onClick={() =>
                    void onAudioUpdated(art.id, null).catch((err: unknown) =>
                      setErrorMsg(err instanceof Error ? err.message : "删除录音失败，请重试"),
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-full border border-[#2B241E]/25 bg-white px-2.5 py-1 text-[#B84A24]"
                >
                  <Trash2 className="h-3 w-3" /> 删除录音
                </button>
              )}
            </div>
          </div>
          {art.audio_url && (
            <audio controls src={art.audio_url} className="h-9 w-full" preload="metadata" />
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-[#FAF6EE] p-3 text-xs font-bold">
          <span className="text-[#2B241E]">换画风再变一次：</span>
          <select
            aria-label="选择新画风"
            value={nextStyle}
            onChange={(e) => setNextStyle(e.target.value as DrawingStyleKey)}
            className="rounded-xl border border-[#2B241E]/30 bg-white px-2.5 py-1.5"
          >
            {DRAWING_STYLES.map((st) => (
              <option key={st.id} value={st.id}>
                {st.emoji} {st.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={restyling}
            onClick={() => void handleRestyle()}
            className="inline-flex items-center gap-1 rounded-full border border-[#2B241E] bg-[#F6D58E] px-3.5 py-1.5 font-extrabold text-[#2B241E] disabled:opacity-50"
          >
            <Wand2 className="h-3.5 w-3.5" /> {restyling ? "重绘中…" : "生成新画风"}
          </button>
        </div>

        {errorMsg && <p role="alert" className="text-xs font-bold text-[#B84A24]">{errorMsg}</p>}

        <div className="flex flex-wrap items-center justify-end gap-2">
          {art.sketch_url && (
            <button
              type="button"
              onClick={() =>
                void downloadImage(art.sketch_url!, `family-sketch-${art.id}`).catch(() =>
                  setErrorMsg("下载原稿失败，请重试"),
                )
              }
              className="inline-flex items-center gap-1 rounded-full border border-[#2B241E]/30 bg-white px-3.5 py-1.5 text-xs font-bold"
            >
              <Download className="h-3.5 w-3.5" /> 下载手绘原稿
            </button>
          )}
          {art.image_url && (
            <button
              type="button"
              onClick={() =>
                void downloadImage(art.image_url!, `family-drawing-${art.id}`).catch(() =>
                  setErrorMsg("下载成品失败，请重试"),
                )
              }
              className="inline-flex items-center gap-1 rounded-full border border-[#2B241E]/30 bg-white px-3.5 py-1.5 text-xs font-bold"
            >
              <Download className="h-3.5 w-3.5" /> 下载 AI 成品
            </button>
          )}
          {onCreateStorybook && (
            <button
              type="button"
              onClick={() => {
                onCreateStorybook(art.english_phrase);
                onClose();
              }}
              className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#2B241E] bg-[#388660] px-4 py-1.5 text-xs font-extrabold text-white"
            >
              <BookOpen className="h-3.5 w-3.5" /> 用这幅画编短篇绘本
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
