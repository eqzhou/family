import { ImagePlus, MoonStar, Star, X } from "lucide-react";
import { type ChangeEvent, type FormEvent, type ReactElement, useState } from "react";
import { compressPhotoForUpload } from "../../services/imageCompress";
import { uploadMediaFile } from "../../services/mediaApi";
import { dedupeStringIds } from "../../services/outingHelpers";
import { bedtimeParticipant } from "../../services/hubActivities";
import type { ChildProfile } from "../../types/api";
import type { CompleteOutingPlanReq, OutingPlan, OutingPlanCompleteResult } from "../../types/outing";

interface Props {
  plan: OutingPlan;
  childrenList: ChildProfile[];
  uploadChildId: string;
  busy: boolean;
  onSubmit: (planId: string, req: CompleteOutingPlanReq) => Promise<OutingPlanCompleteResult | null>;
  onTellBedtime: (seedText: string, targetChildId?: string) => void;
  onClose: () => void;
}

export function OutingRecapModal({
  plan,
  childrenList,
  uploadChildId,
  busy,
  onSubmit,
  onTellBedtime,
  onClose,
}: Props): ReactElement {
  const [rating, setRating] = useState(plan.review_rating ?? 5);
  const [quoteZh, setQuoteZh] = useState(plan.review_quote_zh);
  const [notesZh, setNotesZh] = useState(plan.review_notes_zh);
  const [photos, setPhotos] = useState<string[]>(plan.review_photos);
  const [selectedChildIds, setSelectedChildIds] = useState<string[]>(() =>
    plan.participant_child_ids.length > 0
      ? plan.participant_child_ids
      : childrenList.map((c) => c.id),
  );
  const [uploading, setUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [result, setResult] = useState<OutingPlanCompleteResult | null>(null);

  const bedtimeId = result && bedtimeParticipant(childrenList, result.plan.participant_child_ids);
  const toggleChild = (cid: string) => {
    setSelectedChildIds((prev) =>
      prev.includes(cid) ? prev.filter((id) => id !== cid) : dedupeStringIds([...prev, cid]),
    );
  };

  const handlePhotos = async (evt: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(evt.target.files ?? []);
    evt.target.value = "";
    if (!files.length) return;
    const room = Math.max(0, 9 - photos.length);
    if (room === 0) {
      setErrorMsg("最多上传 9 张出游照片");
      return;
    }
    const targetOwner = selectedChildIds[0] || uploadChildId || childrenList[0]?.id;
    if (!targetOwner) {
      setErrorMsg("请先选择至少一位参与宝贝后再上传照片");
      return;
    }
    setUploading(true);
    setErrorMsg("");
    const added: string[] = [];
    try {
      for (const file of files.slice(0, room)) {
        const compressed = await compressPhotoForUpload(file);
        const uploaded = await uploadMediaFile(targetOwner, "photo", compressed, "周末出游照片");
        added.push(uploaded.url);
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "照片上传失败，请稍后重试");
    } finally {
      if (added.length > 0) {
        setPhotos((prev) => [...prev, ...added].slice(0, 9));
      }
      setUploading(false);
    }
  };

  const handleComplete = async (e: FormEvent) => {
    e.preventDefault();
    if (busy || uploading) return;
    setErrorMsg("");
    const res = await onSubmit(plan.id, {
      review_rating: rating,
      review_quote_zh: quoteZh.trim(),
      review_notes_zh: notesZh.trim(),
      photo_urls: photos,
      participant_child_ids: dedupeStringIds(selectedChildIds),
    });
    if (res) setResult(res);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="出游复盘与打卡领星"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#2B241E]/45 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="paper-card max-h-[88vh] w-full max-w-lg overflow-y-auto rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] p-5 sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 border-b border-[#2B241E]/10 pb-3">
          <h2 className="text-lg font-extrabold text-[#2B241E]">
            {result ? "出游记忆已珍藏！" : `复盘：${plan.title_zh}`}
          </h2>
          <button
            type="button"
            aria-label="关闭复盘窗口"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full border border-[#2B241E]/20 bg-[#FAF6EE]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {result ? (
          <div className="mt-4 flex flex-col gap-3">
            <p className="rounded-2xl bg-[#EDF9F2] p-3.5 text-sm font-extrabold text-[#225C3E]">
              {result.already_completed
                ? "该行程之前已完成复盘，未重复发星或写入记录。"
                : `已同步写入 ${result.milestones_created.length} 条成长册出游里程碑、点亮 ${result.habit_checkins_created.length} 条当日户外打卡，参与宝贝各获 +2 ⭐！`}
            </p>
            {bedtimeId && result.bedtime_memory_seed_zh && (
              <div className="rounded-2xl bg-[#EFEAF9] p-3.5 text-xs font-bold text-[#3F2E72]">
                <p>已备好晚安故事回忆素材：</p>
                <p className="mt-1 font-semibold leading-relaxed">{result.bedtime_memory_seed_zh}</p>
              </div>
            )}
            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-full border border-[#2B241E]/25 bg-white px-4 py-2 text-xs font-bold text-[#2B241E]"
              >
                完成
              </button>
              {bedtimeId && (
                <button
                  type="button"
                  onClick={() =>
                    onTellBedtime(
                      result.bedtime_memory_seed_zh,
                      bedtimeId,
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#4C368A] px-5 py-2 text-xs font-extrabold text-white"
                >
                  <MoonStar className="h-4 w-4" /> 今晚把这次出游讲成晚安故事
                </button>
              )}
            </div>
          </div>
        ) : (
          <form onSubmit={(e) => void handleComplete(e)} className="mt-4 flex flex-col gap-3.5">
            <div>
              <span className="text-xs font-extrabold text-[#68594B]">本次出游评分：</span>
              <div className="mt-1.5 flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    aria-label={`${n} 分`}
                    aria-pressed={rating === n}
                    onClick={() => setRating(n)}
                    className="rounded-lg p-1"
                  >
                    <Star
                      className={`h-6 w-6 ${
                        n <= rating ? "fill-[#D89216] text-[#D89216]" : "text-[#D4CBBF]"
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="text-xs font-extrabold text-[#68594B]">参与宝贝（自动各 +2 ⭐）：</span>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {childrenList.map((ch) => {
                  const picked = selectedChildIds.includes(ch.id);
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      aria-pressed={picked}
                      onClick={() => toggleChild(ch.id)}
                      className={`rounded-full border px-3 py-1 text-xs font-bold ${
                        picked
                          ? "border-[#388660] bg-[#EDF9F2] text-[#225C3E]"
                          : "border-[#2B241E]/20 bg-white text-[#68594B]"
                      }`}
                    >
                      {ch.avatar_emoji || "🌟"} {ch.display_name}
                    </button>
                  );
                })}
              </div>
            </div>

            <input
              type="text"
              maxLength={160}
              value={quoteZh}
              onChange={(e) => setQuoteZh(e.target.value)}
              placeholder="宝贝今天说的一句可爱金句（可选）"
              className="rounded-xl border border-[#2B241E]/25 bg-[#FAF5EB] px-3.5 py-2 text-sm font-semibold"
            />
            <textarea
              rows={3}
              maxLength={400}
              value={notesZh}
              onChange={(e) => setNotesZh(e.target.value)}
              placeholder="真实遛娃心得、停车或避坑总结（可选）"
              className="rounded-xl border border-[#2B241E]/25 bg-[#FAF5EB] px-3.5 py-2 text-sm font-semibold"
            />

            <div className="flex flex-col gap-2">
              <label className="inline-flex cursor-pointer items-center gap-1.5 self-start rounded-full border border-[#2B241E]/25 bg-white px-3.5 py-1.5 text-xs font-bold hover:bg-[#FAF6EE]">
                <ImagePlus className="h-4 w-4 text-[#388660]" />
                {uploading ? "上传中..." : `添加出游照片（${photos.length}/9）`}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  disabled={uploading || photos.length >= 9}
                  onChange={(e) => void handlePhotos(e)}
                  className="hidden"
                />
              </label>
              {photos.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {photos.map((url, idx) => (
                    <div
                      key={url}
                      className="relative h-16 w-16 overflow-hidden rounded-xl border border-[#2B241E]/20"
                    >
                      <img src={url} alt={`复盘照片 ${idx + 1}`} className="h-full w-full object-cover" />
                      <button
                        type="button"
                        aria-label={`移除照片 ${idx + 1}`}
                        onClick={() => setPhotos((prev) => prev.filter((_, i) => i !== idx))}
                        className="absolute right-0.5 top-0.5 rounded-full bg-black/65 p-0.5 text-white"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {errorMsg && <p className="text-xs font-extrabold text-[#D96B43]">{errorMsg}</p>}
            <p className="text-[11px] font-semibold text-[#68594B]">
              提交后自动写入小脚印成长册「亲子出游」里程碑、点亮当日家庭时光户外打卡，并为每位参与宝贝发放 +2 ⭐。
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-full border border-[#2B241E]/25 bg-white px-4 py-2 text-xs font-bold text-[#68594B]"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={busy || uploading}
                className="rounded-full border-2 border-[#2B241E] bg-[#388660] px-5 py-2 text-xs font-extrabold text-white disabled:opacity-50"
              >
                {busy ? "正在保存..." : "完成复盘并打卡领星"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
