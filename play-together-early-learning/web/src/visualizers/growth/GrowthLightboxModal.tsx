import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { type ReactElement, useEffect, useState } from "react";
import type { TimelineEntry } from "../../types/companion";

interface Props {
  entry: TimelineEntry;
  initialPhotoIndex?: number;
  onClose: () => void;
}

export function GrowthLightboxModal({
  entry,
  initialPhotoIndex = 0,
  onClose,
}: Props): ReactElement {
  const photos =
    entry.media_urls && entry.media_urls.length > 0
      ? entry.media_urls
      : entry.image_url
        ? [entry.image_url]
        : [];
  const [photoIdx, setPhotoIdx] = useState(
    Math.min(Math.max(0, initialPhotoIndex), Math.max(0, photos.length - 1)),
  );
  const [sliderPct, setSliderPct] = useState(50);
  const hasSketchCompare = Boolean(entry.kind === "artwork" && entry.image_url && entry.sketch_url);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const activePhoto = photos[photoIdx] ?? entry.image_url ?? "";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="成长相册大图查看"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1D1814]/82 p-4 backdrop-blur-xs"
    >
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col gap-4 overflow-y-auto rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-[#68594B]">
              <span className="rounded-full bg-[#FEF6E0] px-2.5 py-0.5 text-[#7D520A]">
                {entry.badge_zh}
              </span>
              <span>{entry.occurred_date}</span>
              {entry.child_age_label_zh && <span>· {entry.child_age_label_zh}</span>}
            </div>
            <h3 className="mt-1 text-lg font-extrabold text-[#2B241E]">{entry.title_zh}</h3>
          </div>
          <button
            type="button"
            aria-label="关闭大图查看"
            onClick={onClose}
            className="rounded-full border border-[#2B241E]/20 p-2 hover:bg-[#FAF6EE]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {hasSketchCompare ? (
          <div className="space-y-2">
            <div className="relative mx-auto aspect-square w-full max-w-[440px] overflow-hidden rounded-2xl border-2 border-[#2B241E]/20 bg-[#FAF6EE]">
              <img
                src={entry.image_url ?? ""}
                alt={entry.title_zh}
                className="absolute inset-0 h-full w-full object-cover"
              />
              <img
                src={entry.sketch_url ?? ""}
                alt="手绘原稿"
                className="absolute inset-0 h-full w-full object-cover"
                style={{ clipPath: `inset(0 ${100 - sliderPct}% 0 0)` }}
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow-[0_0_6px_rgba(0,0,0,0.65)]"
                style={{ left: `${sliderPct}%` }}
              />
              <span className="absolute left-2.5 top-2.5 rounded-full bg-black/55 px-2 py-0.5 text-[11px] font-bold text-white">
                手绘原稿
              </span>
              <span className="absolute right-2.5 top-2.5 rounded-full bg-black/55 px-2 py-0.5 text-[11px] font-bold text-white">
                AI 水彩
              </span>
            </div>
            <label className="mx-auto flex max-w-[440px] items-center gap-2 text-xs font-bold text-[#68594B]">
              滑动对比手绘原稿 ↔ AI 水彩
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
        ) : activePhoto ? (
          <div className="relative mx-auto flex w-full max-w-[520px] items-center justify-center">
            <img
              src={activePhoto}
              alt={`${entry.title_zh} ${photoIdx + 1}`}
              className="max-h-[58vh] w-full rounded-2xl border border-[#2B241E]/15 bg-[#FAF6EE] object-contain"
            />
            {photos.length > 1 && (
              <>
                <button
                  type="button"
                  aria-label="上一张照片"
                  onClick={() => setPhotoIdx((i) => (i - 1 + photos.length) % photos.length)}
                  className="absolute left-2 rounded-full bg-black/50 p-2 text-white hover:bg-black/70"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  aria-label="下一张照片"
                  onClick={() => setPhotoIdx((i) => (i + 1) % photos.length)}
                  className="absolute right-2 rounded-full bg-black/50 p-2 text-white hover:bg-black/70"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
                <span className="absolute bottom-2 rounded-full bg-black/55 px-2.5 py-0.5 text-xs font-bold text-white">
                  {photoIdx + 1} / {photos.length}
                </span>
              </>
            )}
          </div>
        ) : null}

        {entry.subtitle_zh && (
          <p className="text-sm font-semibold leading-relaxed text-[#43372C]">{entry.subtitle_zh}</p>
        )}

        {entry.audio_url && (
          <div className="rounded-2xl bg-[#FAF6EE] p-3">
            <p className="mb-1.5 text-xs font-extrabold text-[#2B241E]">🎙️ 童言原声 / 小小解说</p>
            <audio controls src={entry.audio_url} className="h-9 w-full" preload="metadata" />
          </div>
        )}
      </div>
    </div>
  );
}
