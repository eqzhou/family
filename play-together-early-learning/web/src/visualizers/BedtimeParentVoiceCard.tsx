import { Heart, Mic, Square, Trash2 } from "lucide-react";
import { type ReactElement, useEffect, useRef, useState } from "react";
import { apiClient } from "../services/apiClient";
import { uploadMediaFile } from "../services/mediaApi";
import { type ManualRecordingSession, startManualRecording } from "../speech/manualRecorder";
import { canUseMicrophone } from "../speech/speechBridge";
import type { ParentVoicePlayMode } from "../types/api";

interface Props {
  childId: string;
  childName: string;
  parentVoiceUrl: string;
  playMode: ParentVoicePlayMode;
  onUpdated: (mediaId: string, url: string, mode: ParentVoicePlayMode) => void;
}

const MODE_LABELS: ReadonlyArray<{ id: ParentVoicePlayMode; label: string }> = [
  { id: "before", label: "开播前" },
  { id: "after", label: "播完后" },
  { id: "both", label: "播前+播后" },
  { id: "off", label: "暂停播放" },
];

export function BedtimeParentVoiceCard({
  childId,
  childName,
  parentVoiceUrl,
  playMode,
  onUpdated,
}: Props): ReactElement {
  const [recording, setRecording] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const sessionRef = useRef<ManualRecordingSession | null>(null);
  const startingRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      sessionRef.current?.cancel();
      sessionRef.current = null;
    };
  }, []);

  const persistBlob = async (blob: Blob | null) => {
    if (!blob) return;
    setSaving(true);
    setErrorMsg("");
    try {
      const uploaded = await uploadMediaFile(childId, "audio", blob, `${childName}的家长晚安录音`);
      const res = await apiClient.updateBedtimePreferences(childId, {
        parent_voice_media_id: uploaded.id,
        play_parent_voice_mode: playMode === "off" ? "both" : playMode,
      });
      onUpdated(res.preferences.parent_voice_media_id, res.preferences.parent_voice_url, res.preferences.play_parent_voice_mode);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "晚安录音保存失败");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleRecord = async () => {
    if (saving) return;
    if (recording && sessionRef.current) {
      setRecording(false);
      const blob = await sessionRef.current.stop();
      sessionRef.current = null;
      await persistBlob(blob);
      return;
    }
    if (startingRef.current || sessionRef.current) return;
    startingRef.current = true;
    setErrorMsg("");
    let session: ManualRecordingSession | null = null;
    try {
      session = await startManualRecording({
        maxDurationMs: 20_000,
        onAutoStop: (blob) => {
          sessionRef.current = null;
          if (mountedRef.current) setRecording(false);
          void persistBlob(blob);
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

  const handleModeChange = async (nextMode: ParentVoicePlayMode) => {
    if (saving) return;
    setSaving(true);
    try {
      const res = await apiClient.updateBedtimePreferences(childId, { play_parent_voice_mode: nextMode });
      onUpdated(res.preferences.parent_voice_media_id, res.preferences.parent_voice_url, res.preferences.play_parent_voice_mode);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "更新播放时机失败");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const res = await apiClient.updateBedtimePreferences(childId, { parent_voice_media_id: "" });
      onUpdated(res.preferences.parent_voice_media_id, res.preferences.parent_voice_url, res.preferences.play_parent_voice_mode);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "删除晚安录音失败");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="flex flex-col gap-3 rounded-3xl border border-[#F4C97A]/20 bg-[#1B1F31] p-4 text-xs text-[#F5EAD6]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Heart className="h-4 w-4 fill-[#F4C97A] text-[#F4C97A]" />
          <span className="text-sm font-extrabold">家长 20 秒专属晚安录音</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canUseMicrophone() && (
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleToggleRecord()}
              className={`inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 font-extrabold transition ${
                recording ? "bg-[#D96B43] text-white" : "bg-[#F4C97A] text-[#181A24]"
              }`}
            >
              {recording ? <Square className="h-3 w-3" /> : <Mic className="h-3.5 w-3.5" />}
              {saving ? "保存中…" : recording ? "停止保存" : parentVoiceUrl ? "重录晚安吻" : "录制晚安语音"}
            </button>
          )}
          {parentVoiceUrl && (
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleDelete()}
              className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-[#141724] px-3 py-1.5 font-bold text-[#F5B091]"
            >
              <Trash2 className="h-3.5 w-3.5" /> 删除
            </button>
          )}
        </div>
      </div>

      {parentVoiceUrl ? (
        <div className="flex flex-wrap items-center gap-3">
          <audio controls src={parentVoiceUrl} className="h-9 min-w-[200px] flex-1" preload="metadata" />
          <div className="flex flex-wrap items-center gap-1">
            {MODE_LABELS.map((m) => (
              <button
                key={m.id}
                type="button"
                disabled={saving}
                aria-pressed={playMode === m.id}
                onClick={() => void handleModeChange(m.id)}
                className={`rounded-full px-2.5 py-1 font-bold ${
                  playMode === m.id ? "bg-[#323A5C] text-[#F4C97A]" : "bg-[#141724] text-[#9F9BB2]"
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <p className="text-[#9F9BB2]">
          录一段“爸爸妈妈永远爱你，晚安好梦”（最长 20 秒），每次给{childName}播晚安故事会自动播放～
        </p>
      )}
      {errorMsg && <p role="alert" className="font-bold text-[#F5B091]">{errorMsg}</p>}
    </section>
  );
}
