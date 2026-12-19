import { ImagePlus, Users, X } from "lucide-react";
import { type ChangeEvent, type ReactElement, useEffect, useState } from "react";
import { apiClient } from "../../services/apiClient";
import { compressPhotoForUpload } from "../../services/imageCompress";
import { uploadMediaFile } from "../../services/mediaApi";
import type { ChildProfile } from "../../types/api";
import type {
  CompanionRole,
  FamilyHabitItem,
  MoodTag,
} from "../../types/companion";
import { MOOD_CHOICES, ROLE_CHOICES } from "./familyMeta";

interface Props {
  siblings: ChildProfile[];
  onClose: () => void;
  onCompleted: (totalStarsEarned: number) => void;
}

interface ChildHabitPick {
  child: ChildProfile;
  habits: FamilyHabitItem[];
  selectedHabitId: string;
  enabled: boolean;
}

export function FamilyBatchCheckinModal({
  siblings,
  onClose,
  onCompleted,
}: Props): ReactElement {
  const [rows, setRows] = useState<ChildHabitPick[]>([]);
  const [loading, setLoading] = useState(true);
  const [noteZh, setNoteZh] = useState("");
  const [role, setRole] = useState<CompanionRole>("family");
  const [mood, setMood] = useState<MoodTag>("happy");
  const [syncAlbum, setSyncAlbum] = useState(false);
  const [photoBlob, setPhotoBlob] = useState<Blob | null>(null);
  const [photoName, setPhotoName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setErrorMsg("");
    Promise.all(siblings.map((c) => apiClient.getFamilyMoments(c.id)))
      .then((overviews) => {
        if (cancelled) return;
        setRows(
          siblings.map((child, idx) => {
            const habits = overviews[idx]?.habits ?? [];
            const firstUnchecked = habits.find((h) => !h.checked_today) ?? habits[0];
            return {
              child,
              habits,
              selectedHabitId: firstUnchecked?.id ?? "",
              enabled: Boolean(firstUnchecked),
            };
          }),
        );
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setErrorMsg(err instanceof Error ? err.message : "读取孩子习惯失败");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [siblings]);

  const handlePhotoPick = async (evt: ChangeEvent<HTMLInputElement>) => {
    const file = evt.target.files?.[0];
    evt.target.value = "";
    if (!file) return;
    setErrorMsg("");
    try {
      const compressed = await compressPhotoForUpload(file);
      setPhotoBlob(compressed);
      setPhotoName(file.name);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "照片处理失败");
    }
  };

  const handleSubmit = async () => {
    const selected = rows.filter((r) => r.enabled && r.selectedHabitId);
    if (selected.length === 0) {
      setErrorMsg("请至少勾选一位孩子及其要打卡的习惯");
      return;
    }
    setSubmitting(true);
    setErrorMsg("");
    try {
      // Upload an isolated copy of the compressed photo per selected child so media ownership stays strict.
      const targets = [];
      for (const row of selected) {
        let photoUrl = "";
        if (photoBlob) {
          const uploaded = await uploadMediaFile(row.child.id, "photo", photoBlob, "全家陪伴合影");
          photoUrl = uploaded.url;
        }
        targets.push({
          child_id: row.child.id,
          habit_id: row.selectedHabitId,
          photo_url: photoUrl,
        });
      }
      const res = await apiClient.batchCheckinFamilyHabits({
        targets,
        note_zh: noteZh.trim(),
        companion_role: role,
        mood_tag: mood,
        sync_to_growth_album: syncAlbum,
      });
      onCompleted(res.total_stars_earned);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "多孩协同打卡失败");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="多孩协同一次打卡"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1D1814]/75 p-4 backdrop-blur-xs"
    >
      <div className="flex max-h-[90vh] w-full max-w-lg flex-col gap-4 overflow-y-auto rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="inline-flex items-center gap-1.5 text-lg font-extrabold text-[#2B241E]">
              <Users className="h-5 w-5 text-[#388660]" /> 多孩协同一次打卡
            </h2>
            <p className="text-xs font-semibold text-[#68594B]">
              一次操作为选中的孩子们同时记账与发星，照片将各自独立私有保存。
            </p>
          </div>
          <button
            type="button"
            aria-label="关闭协同打卡"
            onClick={onClose}
            className="rounded-full border border-[#2B241E]/20 p-2"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {loading ? (
          <p className="py-6 text-center text-sm font-bold text-[#68594B]">正在读取每位宝贝的习惯…</p>
        ) : (
          <div className="flex flex-col gap-2.5">
            {rows.map((row) => (
              <div
                key={row.child.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#2B241E]/15 bg-[#FAF6EE] p-3"
              >
                <label className="inline-flex items-center gap-2 text-sm font-extrabold text-[#2B241E]">
                  <input
                    type="checkbox"
                    checked={row.enabled}
                    onChange={(e) =>
                      setRows((prev) =>
                        prev.map((item) =>
                          item.child.id === row.child.id
                            ? { ...item, enabled: e.target.checked }
                            : item,
                        ),
                      )
                    }
                    className="h-4 w-4 accent-[#388660]"
                  />
                  <span>{row.child.avatar_emoji}</span>
                  <span>{row.child.display_name}</span>
                </label>
                <select
                  aria-label={`${row.child.display_name}的打卡习惯`}
                  disabled={!row.enabled}
                  value={row.selectedHabitId}
                  onChange={(e) =>
                    setRows((prev) =>
                      prev.map((item) =>
                        item.child.id === row.child.id
                          ? { ...item, selectedHabitId: e.target.value }
                          : item,
                      ),
                    )
                  }
                  className="max-w-[210px] rounded-lg border border-[#2B241E]/20 bg-white px-2.5 py-1 text-xs font-bold disabled:opacity-50"
                >
                  {row.habits.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.title_zh}{h.checked_today ? "（今日已签）" : ""}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
          <span className="text-[#68594B]">陪伴者：</span>
          {ROLE_CHOICES.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setRole(r.id)}
              className={`rounded-full border px-2.5 py-1 ${role === r.id ? "border-[#2B241E] bg-[#F6D58E]" : "border-[#2B241E]/20 bg-white"}`}
            >
              {r.emoji} {r.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold">
          <span className="text-[#68594B]">心情：</span>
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

        <input
          type="text"
          maxLength={120}
          value={noteZh}
          onChange={(e) => setNoteZh(e.target.value)}
          placeholder="写一句共同的温暖小记（可选）"
          className="rounded-xl border border-[#2B241E]/25 bg-[#FAF5EB] px-3.5 py-2 text-sm font-semibold"
        />

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#2B241E]/20 bg-white px-3 py-1.5">
            <ImagePlus className="h-4 w-4 text-[#388660]" />
            <span>{photoName ? `已选：${photoName.slice(0, 14)}` : "附合影照片（可选）"}</span>
            <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => void handlePhotoPick(e)} className="hidden" />
          </label>
          <label className="inline-flex cursor-pointer items-center gap-1.5 text-[#2B241E]">
            <input type="checkbox" checked={syncAlbum} onChange={(e) => setSyncAlbum(e.target.checked)} className="h-4 w-4 accent-[#388660]" />
            同步珍藏到小脚印
          </label>
        </div>

        {errorMsg && <p className="text-xs font-extrabold text-[#D96B43]">{errorMsg}</p>}

        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-full border border-[#2B241E]/20 bg-white px-4 py-2 text-xs font-bold">
            取消
          </button>
          <button
            type="button"
            disabled={loading || submitting}
            onClick={() => void handleSubmit()}
            className="rounded-full border-2 border-[#2B241E] bg-[#388660] px-5 py-2 text-xs font-extrabold text-white disabled:opacity-50"
          >
            {submitting ? "正在同步打卡…" : "一起完成打卡"}
          </button>
        </div>
      </div>
    </div>
  );
}
