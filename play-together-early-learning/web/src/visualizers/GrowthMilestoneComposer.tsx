import { ImagePlus, MapPin, Mic, Plus, Save, Square, Trash2, X } from "lucide-react";
import { type ChangeEvent, type FormEvent, type ReactElement, useEffect, useRef, useState } from "react";
import { compressPhotoForUpload } from "../services/imageCompress";
import { uploadMediaFile } from "../services/mediaApi";
import { formatLocalDateKey } from "../services/resumeUi";
import { type ManualRecordingSession, startManualRecording } from "../speech/manualRecorder";
import { canUseMicrophone } from "../speech/speechBridge";
import type { CreateMilestoneReq, MilestoneCategory, UpdateMilestoneReq } from "../types/companion";

export interface MilestoneEditSeed {
  id: string;
  category: MilestoneCategory;
  title_zh: string;
  note_zh: string;
  happened_date: string;
  icon_key: string;
  height_cm: number | null;
  weight_kg: number | null;
  media_urls: string[];
  audio_url: string;
  location_zh: string;
}

interface Props {
  childId: string;
  busy: boolean;
  editTarget?: MilestoneEditSeed | null;
  onCancelEdit?: () => void;
  onSubmit: (req: CreateMilestoneReq) => Promise<boolean>;
  onUpdate?: (milestoneId: string, req: UpdateMilestoneReq) => Promise<boolean>;
}

const CATEGORIES: Array<{ id: MilestoneCategory; label: string; defaultIcon: string }> = [
  { id: "first_time", label: "第一次突破", defaultIcon: "trophy_crown" },
  { id: "quote", label: "童言暖语", defaultIcon: "bird" },
  { id: "body_growth", label: "身高体重", defaultIcon: "dino" },
  { id: "outing", label: "亲子出游", defaultIcon: "kite" },
  { id: "proud_moment", label: "闪光时刻", defaultIcon: "star" },
];

const ICON_CHOICES: Array<{ key: string; label: string }> = [
  { key: "star", label: "⭐" }, { key: "trophy_crown", label: "👑" }, { key: "dino", label: "🦕" },
  { key: "bear", label: "🐻" }, { key: "rabbit", label: "🐰" }, { key: "frog", label: "🐸" },
  { key: "kite", label: "🪁" }, { key: "apple", label: "🍎" }, { key: "strawberry", label: "🍓" },
  { key: "studio_storybook", label: "📚" }, { key: "studio_palette", label: "🎨" },
  { key: "studio_clock", label: "⏰" }, { key: "cat", label: "🐱" }, { key: "duck", label: "🦆" },
  { key: "lion", label: "🦁" }, { key: "bird", label: "🐦" },
];

export function GrowthMilestoneComposer({
  childId,
  busy,
  editTarget = null,
  onCancelEdit,
  onSubmit,
  onUpdate,
}: Props): ReactElement {
  const [category, setCategory] = useState<MilestoneCategory>("first_time");
  const [titleZh, setTitleZh] = useState("");
  const [noteZh, setNoteZh] = useState("");
  const [locationZh, setLocationZh] = useState("");
  const [iconKey, setIconKey] = useState("trophy_crown");
  const [happenedDate, setHappenedDate] = useState(() => formatLocalDateKey());
  const [heightText, setHeightText] = useState("");
  const [weightText, setWeightText] = useState("");
  const [mediaUrls, setMediaUrls] = useState<string[]>([]);
  const [audioUrl, setAudioUrl] = useState("");
  const [uploading, setUploading] = useState(false);
  const [recording, setRecording] = useState(false);
  const [localError, setLocalError] = useState("");
  const recorderRef = useRef<ManualRecordingSession | null>(null);
  const startingRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      recorderRef.current?.cancel();
      recorderRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (editTarget) {
      setCategory(editTarget.category);
      setTitleZh(editTarget.title_zh);
      setNoteZh(editTarget.note_zh);
      setLocationZh(editTarget.location_zh);
      setIconKey(editTarget.icon_key || "star");
      setHappenedDate(editTarget.happened_date || formatLocalDateKey());
      setHeightText(editTarget.height_cm !== null ? String(editTarget.height_cm) : "");
      setWeightText(editTarget.weight_kg !== null ? String(editTarget.weight_kg) : "");
      setMediaUrls(editTarget.media_urls);
      setAudioUrl(editTarget.audio_url);
      setLocalError("");
    }
  }, [editTarget]);

  useEffect(() => () => { recorderRef.current?.cancel(); }, []);

  const handlePhotoChange = async (evt: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(evt.target.files ?? []);
    evt.target.value = "";
    if (!files.length) return;
    const room = Math.max(0, 9 - mediaUrls.length);
    if (room === 0) { setLocalError("单条记录最多上传 9 张照片"); return; }
    setUploading(true);
    setLocalError("");
    const added: string[] = [];
    try {
      for (const file of files.slice(0, room)) {
        const compressed = await compressPhotoForUpload(file);
        const uploaded = await uploadMediaFile(childId, "photo", compressed, "成长册照片");
        added.push(uploaded.url);
      }
    } catch (err: unknown) {
      setLocalError(err instanceof Error ? err.message : "照片上传失败，请稍后重试");
    } finally {
      if (added.length > 0 && mountedRef.current) {
        setMediaUrls((prev) => [...prev, ...added].slice(0, 9));
      }
      if (mountedRef.current) setUploading(false);
    }
  };

  const handleToggleVoice = async () => {
    setLocalError("");
    if (recording && recorderRef.current) {
      setRecording(false);
      const blob = await recorderRef.current.stop();
      recorderRef.current = null;
      if (!blob) return;
      setUploading(true);
      try {
        const uploaded = await uploadMediaFile(childId, "audio", blob, "童言原声");
        setAudioUrl(uploaded.url);
      } catch (err: unknown) {
        setLocalError(err instanceof Error ? err.message : "录音上传失败");
      } finally {
        setUploading(false);
      }
      return;
    }
    if (startingRef.current || recorderRef.current) return;
    startingRef.current = true;
    let session: ManualRecordingSession | null = null;
    try {
      session = await startManualRecording({
        maxDurationMs: 20_000,
        onAutoStop: async (blob) => {
          recorderRef.current = null;
          if (mountedRef.current) setRecording(false);
          if (!blob) return;
          if (mountedRef.current) setUploading(true);
          try {
            const uploaded = await uploadMediaFile(childId, "audio", blob, "童言原声");
            if (mountedRef.current) setAudioUrl(uploaded.url);
          } catch (err: unknown) {
            if (mountedRef.current) setLocalError(err instanceof Error ? err.message : "录音上传失败");
          } finally {
            if (mountedRef.current) setUploading(false);
          }
        },
      });
    } finally {
      startingRef.current = false;
    }
    if (!session) {
      if (mountedRef.current) setLocalError("未能开启麦克风，请检查浏览器权限");
      return;
    }
    if (!mountedRef.current) {
      session.cancel();
      return;
    }
    recorderRef.current = session;
    setRecording(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy || uploading || recording) return;
    const cleanTitle = titleZh.trim();
    if (!cleanTitle) { setLocalError("请写一句里程碑小标题，例如：第一次自己骑两轮车"); return; }
    let heightCm: number | null = null;
    let weightKg: number | null = null;
    if (heightText.trim()) {
      const h = Number(heightText);
      if (!Number.isFinite(h) || h < 30 || h > 210) { setLocalError("身高请填写 30–210 cm"); return; }
      heightCm = h;
    }
    if (weightText.trim()) {
      const w = Number(weightText);
      if (!Number.isFinite(w) || w < 2 || w > 120) { setLocalError("体重请填写 2–120 kg"); return; }
      weightKg = w;
    }
    setLocalError("");
    const payload: CreateMilestoneReq = {
      category, title_zh: cleanTitle, note_zh: noteZh.trim(), happened_date: happenedDate || null,
      icon_key: iconKey, height_cm: heightCm, weight_kg: weightKg,
      media_urls: mediaUrls, audio_url: audioUrl, location_zh: locationZh.trim(),
    };
    const ok = editTarget && onUpdate
      ? await onUpdate(editTarget.id, payload)
      : await onSubmit(payload);
    if (ok && !editTarget) {
      setTitleZh(""); setNoteZh(""); setLocationZh(""); setHeightText("");
      setWeightText(""); setMediaUrls([]); setAudioUrl("");
    }
  };

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      className="no-print paper-card flex flex-col gap-3 rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-extrabold text-[#2B241E]">
          {editTarget ? "编辑成长脚印" : "记录新脚印（保存成功 +1 ⭐）"}
        </h2>
        <div className="flex flex-wrap gap-1.5">
          {CATEGORIES.map((cat) => (
            <button key={cat.id} type="button" aria-pressed={category === cat.id}
              onClick={() => { setCategory(cat.id); if (!editTarget) setIconKey(cat.defaultIcon); }}
              className={`rounded-full border px-3 py-1 text-xs font-extrabold ${category === cat.id ? "border-[#2B241E] bg-[#F6D58E] text-[#2B241E]" : "border-[#2B241E]/20 bg-[#FAF6EE] text-[#68594B]"}`}>
              {cat.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-4">
        <input type="text" maxLength={80} value={titleZh} onChange={(e) => setTitleZh(e.target.value)}
          placeholder="标题，如：第一次独立拼完大拼图"
          className="rounded-xl border border-[#2B241E]/25 bg-[#FAF5EB] px-3.5 py-2 text-sm font-semibold sm:col-span-2" />
        <input type="date" aria-label="发生日期" value={happenedDate} onChange={(e) => setHappenedDate(e.target.value)}
          className="rounded-xl border border-[#2B241E]/25 bg-[#FAF5EB] px-3 py-2 text-sm font-semibold" />
        <label className="relative flex items-center">
          <MapPin className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[#7A6B5C]" />
          <input type="text" maxLength={60} value={locationZh} onChange={(e) => setLocationZh(e.target.value)}
            placeholder="地点（可选）"
            className="w-full rounded-xl border border-[#2B241E]/25 bg-[#FAF5EB] py-2 pl-8 pr-2.5 text-sm font-semibold" />
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-1">
        <span className="mr-1 text-xs font-bold text-[#68594B]">图标：</span>
        {ICON_CHOICES.map((ic) => (
          <button key={ic.key} type="button" aria-label={`选择图标 ${ic.key}`} aria-pressed={iconKey === ic.key}
            onClick={() => setIconKey(ic.key)}
            className={`h-8 w-8 rounded-lg border text-base ${iconKey === ic.key ? "border-[#2B241E] bg-[#F6D58E]" : "border-[#2B241E]/15 bg-white"}`}>
            {ic.label}
          </button>
        ))}
      </div>

      {(category === "body_growth" || heightText || weightText) && (
        <div className="grid grid-cols-2 gap-2.5">
          <input type="number" step="0.1" min={30} max={210} value={heightText} onChange={(e) => setHeightText(e.target.value)}
            placeholder="身高 cm（可选，如 116.5）" className="rounded-xl border border-[#2B241E]/25 bg-[#FAF5EB] px-3.5 py-2 text-sm font-semibold" />
          <input type="number" step="0.1" min={2} max={120} value={weightText} onChange={(e) => setWeightText(e.target.value)}
            placeholder="体重 kg（可选，如 20.6）" className="rounded-xl border border-[#2B241E]/25 bg-[#FAF5EB] px-3.5 py-2 text-sm font-semibold" />
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#2B241E]/25 bg-white px-3.5 py-1.5 hover:bg-[#FAF6EE]">
          <ImagePlus className="h-4 w-4 text-[#388660]" />
          {uploading ? "上传中…" : `添加照片（${mediaUrls.length}/9）`}
          <input type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={uploading || mediaUrls.length >= 9}
            onChange={(e) => void handlePhotoChange(e)} className="hidden" />
        </label>
        {canUseMicrophone() && (
          <button type="button" disabled={uploading} onClick={() => void handleToggleVoice()}
            className={`inline-flex items-center gap-1 rounded-full border px-3.5 py-1.5 ${recording ? "border-[#2B241E] bg-[#D96B43] text-white" : "border-[#2B241E]/25 bg-[#EBF3FA] text-[#204E7A]"}`}>
            {recording ? <Square className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
            {recording ? "停止并保存童声" : audioUrl ? "重录童言原声" : "录制童言原声（≤20秒）"}
          </button>
        )}
        {audioUrl && (
          <button type="button" onClick={() => setAudioUrl("")} className="inline-flex items-center gap-1 rounded-full border border-[#D96B43]/30 bg-white px-2.5 py-1 text-[#B84A24]">
            <Trash2 className="h-3 w-3" /> 移除录音
          </button>
        )}
      </div>

      {mediaUrls.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {mediaUrls.map((url, idx) => (
            <div key={url} className="relative h-16 w-16 overflow-hidden rounded-xl border border-[#2B241E]/20">
              <img src={url} alt={`已上传照片 ${idx + 1}`} className="h-full w-full object-cover" />
              <button type="button" aria-label={`移除照片 ${idx + 1}`}
                onClick={() => setMediaUrls((prev) => prev.filter((_, i) => i !== idx))}
                className="absolute right-0.5 top-0.5 rounded-full bg-black/65 p-0.5 text-white">
                <X className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      {audioUrl && <audio controls src={audioUrl} className="h-9 w-full max-w-md" preload="metadata" />}

      <div className="flex flex-wrap items-center gap-2.5">
        <input type="text" maxLength={400} value={noteZh} onChange={(e) => setNoteZh(e.target.value)}
          placeholder="补充一句温暖回忆或宝贝原话（可选）"
          className="min-w-[200px] flex-1 rounded-xl border border-[#2B241E]/25 bg-[#FAF5EB] px-3.5 py-2 text-sm font-semibold" />
        {editTarget && onCancelEdit && (
          <button type="button" onClick={onCancelEdit} className="rounded-full border border-[#2B241E]/25 bg-white px-4 py-2 text-xs font-bold text-[#68594B]">
            取消
          </button>
        )}
        <button type="submit" disabled={busy || uploading || recording}
          className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#2B241E] bg-[#388660] px-5 py-2 text-sm font-extrabold text-white disabled:opacity-50">
          {editTarget ? <Save className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
          {busy ? "保存中..." : editTarget ? "保存修改" : "珍藏进成长册"}
        </button>
      </div>
      {localError && <p className="text-xs font-extrabold text-[#D96B43]">{localError}</p>}
    </form>
  );
}
