import { CheckCircle2, ImagePlus, RotateCcw, Sparkles, X } from "lucide-react";
import { type ChangeEvent, type ReactElement, useState } from "react";
import { compressPhotoForUpload } from "../../services/imageCompress";
import { uploadMediaFile } from "../../services/mediaApi";
import type {
  CheckinHabitReqPayload,
  CompanionRole,
  FamilyHabitItem,
  MoodTag,
} from "../../types/companion";
import { TokenIllustration } from "../SvgIcons";
import {
  CATEGORY_LABELS,
  MOOD_CHOICES,
  ROLE_CHOICES,
  SCHEDULE_RULE_LABELS,
} from "./familyMeta";

interface Props {
  childId: string;
  habit: FamilyHabitItem;
  mode: "today" | "yesterday";
  targetDateIso: string;
  busy: boolean;
  onCheckin: (payload: CheckinHabitReqPayload) => Promise<void>;
  onRevokeToday: (habitId: string) => Promise<void>;
}

export function FamilyHabitCard({
  childId,
  habit,
  mode,
  targetDateIso,
  busy,
  onCheckin,
  onRevokeToday,
}: Props): ReactElement {
  const isToday = mode === "today";
  const checked = isToday ? habit.checked_today : Boolean(habit.yesterday_checked);
  const savedNote = isToday ? habit.today_note_zh : (habit.yesterday_note_zh ?? "");
  const savedRole = isToday
    ? (habit.today_companion_role ?? "family")
    : (habit.yesterday_companion_role ?? "family");
  const savedMood = (isToday ? habit.today_mood_tag : habit.yesterday_mood_tag) as MoodTag | undefined;
  const savedPhoto = isToday ? (habit.today_photo_url ?? "") : (habit.yesterday_photo_url ?? "");

  const [note, setNote] = useState(savedNote);
  const [role, setRole] = useState<CompanionRole>(savedRole);
  const [mood, setMood] = useState<MoodTag>(savedMood ?? "");
  const [photoUrl, setPhotoUrl] = useState(savedPhoto);
  const [photoDirty, setPhotoDirty] = useState(false);
  const [syncAlbum, setSyncAlbum] = useState(false);
  const [showMeta, setShowMeta] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [localErr, setLocalErr] = useState("");
  const [lastSyncedKey, setLastSyncedKey] = useState(
    `${mode}|${checked}|${savedNote}|${savedRole}|${savedMood ?? ""}|${savedPhoto}`,
  );

  const incomingKey = `${mode}|${checked}|${savedNote}|${savedRole}|${savedMood ?? ""}|${savedPhoto}`;
  if (incomingKey !== lastSyncedKey) {
    setLastSyncedKey(incomingKey);
    setNote(savedNote);
    setRole(savedRole);
    setMood(savedMood ?? "");
    setPhotoUrl(savedPhoto);
    setPhotoDirty(false);
  }

  const handlePhotoPick = async (evt: ChangeEvent<HTMLInputElement>) => {
    const file = evt.target.files?.[0];
    evt.target.value = "";
    if (!file) return;
    setUploading(true);
    setLocalErr("");
    try {
      const compressed = await compressPhotoForUpload(file);
      const uploaded = await uploadMediaFile(childId, "photo", compressed, "家庭时光照片");
      setPhotoUrl(uploaded.url);
      setPhotoDirty(true);
    } catch (err: unknown) {
      setLocalErr(err instanceof Error ? err.message : "照片上传失败");
    } finally {
      setUploading(false);
    }
  };

  const submitCheckin = async (clearNote = false) => {
    if (busy || uploading) return;
    setLocalErr("");
    await onCheckin({
      habit_id: habit.id,
      note_zh: clearNote ? "" : note.trim(),
      clear_note: clearNote,
      checkin_date: targetDateIso,
      companion_role: role,
      mood_tag: mood,
      photo_url: photoDirty || photoUrl !== savedPhoto ? photoUrl : undefined,
      sync_to_growth_album: syncAlbum,
    });
    setPhotoDirty(false);
  };

  const dirty =
    !checked ||
    note.trim() !== savedNote ||
    role !== savedRole ||
    mood !== (savedMood ?? "") ||
    photoDirty ||
    photoUrl !== savedPhoto ||
    syncAlbum;

  return (
    <div
      className={`paper-card flex flex-col justify-between gap-3 rounded-3xl border-2 p-4 sm:p-5 transition ${
        checked ? "border-[#388660] bg-[#EDF9F2]/90" : "border-[#2B241E]/18 bg-[#FFFDF8]"
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-3">
          <TokenIllustration iconKey={habit.icon_key} size={52} />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded-full bg-[#FEF6E0] px-2 py-0.5 text-[10px] font-extrabold text-[#7D520A]">
                {checked ? (isToday ? "今日已签" : "昨日已签") : `+${habit.reward_stars} ⭐`}
              </span>
              <span className="rounded-full bg-[#FAF6EE] px-2 py-0.5 text-[10px] font-bold text-[#68594B]">
                {CATEGORY_LABELS[habit.category ?? "companion"]}
              </span>
              <span className="rounded-full bg-[#EBF3FA] px-2 py-0.5 text-[10px] font-bold text-[#204E7A]">
                本周 {habit.week_done_count ?? 0}/{habit.week_target_count ?? 7}
              </span>
              {habit.scheduled_today === false && isToday && (
                <span className="rounded-full bg-[#F3EAD8] px-2 py-0.5 text-[10px] font-bold text-[#7A6B5C]">
                  {SCHEDULE_RULE_LABELS[habit.schedule_rule ?? "daily"]}
                </span>
              )}
            </div>
            <h3 className="mt-1 text-base font-extrabold text-[#2B241E]">{habit.title_zh}</h3>
            {habit.subtitle_zh && (
              <p className="text-xs font-semibold text-[#68594B]">{habit.subtitle_zh}</p>
            )}
          </div>
        </div>
        {checked && isToday && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void onRevokeToday(habit.id)}
            title="撤销误点并原子回退本次星星"
            className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#D96B43]/35 bg-white px-2.5 py-1 text-[11px] font-extrabold text-[#B84A24] hover:bg-[#FFF5EE] disabled:opacity-50"
          >
            <RotateCcw className="h-3 w-3" /> 撤销
          </button>
        )}
      </div>

      {photoUrl && (
        <div className="relative w-32 overflow-hidden rounded-xl border border-[#2B241E]/15">
          <img src={photoUrl} alt={`${habit.title_zh}现场照`} className="h-24 w-32 object-cover" />
          <button
            type="button"
            aria-label="移除打卡照片"
            onClick={() => { setPhotoUrl(""); setPhotoDirty(true); }}
            className="absolute right-1 top-1 rounded-full bg-black/60 p-0.5 text-white"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      )}

      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-1.5">
          <input
            type="text"
            maxLength={120}
            aria-label={`${habit.title_zh}的陪伴小记`}
            disabled={busy}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={isToday ? "写句今日陪伴小记（可选）" : "补记昨日温暖瞬间（可选）"}
            className="min-w-0 flex-1 rounded-xl border border-[#2B241E]/18 bg-white/90 px-3 py-1.5 text-xs font-semibold text-[#2B241E]"
          />
          {checked && savedNote && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void submitCheckin(true)}
              className="shrink-0 rounded-lg border border-[#2B241E]/20 bg-white px-2 py-1.5 text-[11px] font-bold text-[#68594B] hover:bg-[#FFF5EE]"
            >
              清空小记
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold">
          <button
            type="button"
            onClick={() => setShowMeta((v) => !v)}
            className="text-[#204E7A] hover:underline"
          >
            {showMeta ? "收起角色/照片/同步" : "＋ 陪伴者 / 情绪 / 照片 / 同步成长册"}
          </button>
          <label className="inline-flex cursor-pointer items-center gap-1 text-[#225C3E]">
            <input
              type="checkbox"
              checked={syncAlbum}
              onChange={(e) => setSyncAlbum(e.target.checked)}
              className="h-3.5 w-3.5 accent-[#388660]"
            />
            <Sparkles className="h-3 w-3" /> 珍藏至小脚印
          </label>
        </div>

        {showMeta && (
          <div className="flex flex-col gap-2 rounded-2xl border border-[#2B241E]/10 bg-white/80 p-2.5 text-[11px] font-bold">
            <div className="flex flex-wrap items-center gap-1">
              <span className="text-[#68594B]">陪伴者：</span>
              {ROLE_CHOICES.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setRole(r.id)}
                  className={`rounded-full border px-2 py-0.5 ${role === r.id ? "border-[#2B241E] bg-[#F6D58E]" : "border-[#2B241E]/15 bg-white"}`}
                >
                  {r.emoji} {r.label}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-1">
              <span className="text-[#68594B]">情绪：</span>
              {MOOD_CHOICES.map((m) => (
                <button
                  key={m.id || "none"}
                  type="button"
                  onClick={() => setMood(m.id)}
                  className={`rounded-full border px-2 py-0.5 ${mood === m.id ? "border-[#2B241E] bg-[#EDF9F2]" : "border-[#2B241E]/15 bg-white"}`}
                >
                  {m.emoji} {m.label}
                </button>
              ))}
            </div>
            <label className="inline-flex w-fit cursor-pointer items-center gap-1 rounded-full border border-[#2B241E]/20 bg-[#FAF6EE] px-2.5 py-1">
              <ImagePlus className="h-3.5 w-3.5 text-[#388660]" />
              {uploading ? "上传中…" : photoUrl ? "更换现场照片" : "附现场照片"}
              <input type="file" accept="image/jpeg,image/png,image/webp" disabled={uploading} onChange={(e) => void handlePhotoPick(e)} className="hidden" />
            </label>
          </div>
        )}

        {localErr && <p className="text-[11px] font-bold text-[#D96B43]">{localErr}</p>}

        <button
          type="button"
          disabled={busy || uploading || !dirty}
          onClick={() => void submitCheckin(false)}
          className={`tactile-btn inline-flex min-h-10 items-center justify-center gap-1.5 rounded-2xl px-4 py-2 text-xs font-extrabold transition sm:text-sm ${
            checked
              ? "border-[#388660] bg-white text-[#225C3E] disabled:opacity-70"
              : "border-[#2B241E] bg-[#388660] text-white disabled:opacity-50"
          }`}
        >
          <CheckCircle2 className="h-4 w-4" />
          {busy
            ? "保存中…"
            : checked
              ? dirty
                ? "保存本次更新"
                : isToday ? "今日已陪伴打卡 ✨" : "昨日已补签 ✨"
              : isToday ? `完成打卡（+${habit.reward_stars} ⭐）` : `补签昨日（+${habit.reward_stars} ⭐）`}
        </button>
      </div>
    </div>
  );
}
