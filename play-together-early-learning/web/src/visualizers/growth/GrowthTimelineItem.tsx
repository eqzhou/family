import { BookOpen, Expand, Mic, Pencil, Volume2 } from "lucide-react";
import { type ReactElement, useEffect, useState } from "react";
import { studioVisible } from "../../services/hubActivities";
import type { ChildProfile } from "../../types/api";
import { speakText } from "../../speech/speechBridge";
import type { TimelineEntry } from "../../types/companion";
import { ConfirmDeleteButton } from "../ConfirmDeleteButton";
import { TokenIllustration } from "../SvgIcons";

interface Props {
  child: ChildProfile;
  entry: TimelineEntry;
  onOpenLightbox: (entry: TimelineEntry, photoIdx?: number) => void;
  onOpenStorybook: (bookId: string, isBedtime?: boolean) => void;
  onEditMilestone?: (entry: TimelineEntry) => void;
  onDeleteMilestone?: (milestoneId: string) => void;
}

const MOOD_EMOJI: Record<string, string> = {
  happy: "😊",
  proud: "🥳",
  calm: "😌",
  giggly: "😄",
  brave: "💪",
  cozy: "🥰",
};

export function GrowthTimelineItem({
  child,
  entry,
  onOpenLightbox,
  onOpenStorybook,
  onEditMilestone,
  onDeleteMilestone,
}: Props): ReactElement {
  const photos =
    entry.media_urls && entry.media_urls.length > 0
      ? entry.media_urls
      : entry.image_url
        ? [entry.image_url]
        : [];
  const [failedUrls, setFailedUrls] = useState<Set<string>>(() => new Set());
  const markFailed = (url: string): void => {
    setFailedUrls((prev) => {
      if (prev.has(url)) return prev;
      const next = new Set(prev);
      next.add(url);
      return next;
    });
  };

  useEffect(() => {
    setFailedUrls(new Set());
  }, [entry.id]);

  const singleFailed = photos.length === 1 && failedUrls.has(photos[0]);
  const isBedtimeBook = Boolean(entry.is_bedtime || entry.badge_zh === "晚安故事");
  const moodBadge = entry.mood_tag ? MOOD_EMOJI[entry.mood_tag] ?? "" : "";
  const canEdit = Boolean(entry.milestone_id && !entry.milestone_id.startsWith("mls-fm-") && onEditMilestone);

  return (
    <li className="paper-card relative flex flex-col gap-3 rounded-3xl p-4 sm:p-5">
      <span
        aria-hidden="true"
        className="absolute -left-[29px] top-6 h-3.5 w-3.5 rounded-full border-2 border-[#2B241E] bg-[#F6D58E]"
      />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 flex-1 items-start gap-3.5">
          {photos.length === 1 && !singleFailed ? (
            <button
              type="button"
              onClick={() => onOpenLightbox(entry, 0)}
              className="group relative h-20 w-20 shrink-0 overflow-hidden rounded-2xl border border-[#2B241E]/15"
            >
              <img
                src={photos[0]}
                alt={entry.title_zh}
                onError={() => markFailed(photos[0])}
                className="h-full w-full object-cover transition group-hover:scale-105"
              />
              {entry.sketch_url && (
                <span className="absolute bottom-1 right-1 rounded bg-black/60 px-1 py-0.5 text-[9px] font-bold text-white">
                  对比
                </span>
              )}
            </button>
          ) : photos.length === 0 || singleFailed ? (
            <div className="shrink-0">
              <TokenIllustration iconKey={entry.icon_key} size={64} />
            </div>
          ) : (
            <div className="shrink-0">
              <TokenIllustration iconKey={entry.icon_key} size={48} />
            </div>
          )}

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded-full bg-[#FEF6E0] px-2.5 py-0.5 text-[11px] font-extrabold text-[#7D520A]">
                {entry.badge_zh}
              </span>
              <span className="text-xs font-bold text-[#68594B]">{entry.occurred_date}</span>
              {entry.child_age_label_zh && (
                <span className="rounded-full bg-[#EDF9F2] px-2 py-0.5 text-[11px] font-bold text-[#225C3E]">
                  {entry.child_age_label_zh}
                </span>
              )}
              {moodBadge && <span className="text-sm">{moodBadge}</span>}
              {entry.audio_url && (
                <span className="inline-flex items-center gap-0.5 rounded-full bg-[#EBF3FA] px-2 py-0.5 text-[10px] font-extrabold text-[#204E7A]">
                  <Mic className="h-2.5 w-2.5" /> 原声
                </span>
              )}
            </div>
            <h2 className="mt-1 text-base font-extrabold text-[#2B241E] sm:text-lg">
              {entry.title_zh}
            </h2>
            {entry.subtitle_zh && (
              <p className="mt-0.5 text-xs font-semibold leading-relaxed text-[#68594B] sm:text-sm">
                {entry.subtitle_zh}
              </p>
            )}
          </div>
        </div>

        <div className="no-print flex shrink-0 flex-wrap items-center gap-1.5 self-end sm:self-center">
          {(photos.length > 0 || entry.sketch_url) && (
            <button
              type="button"
              aria-label={`放大查看${entry.title_zh}`}
              onClick={() => onOpenLightbox(entry, 0)}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-[#2B241E]/20 bg-[#FFFDF8] text-[#2B241E] hover:bg-[#F3EAD8]"
            >
              <Expand className="h-4 w-4" />
            </button>
          )}
          {entry.spoken_text && (
            <button
              type="button"
              aria-label={`朗读${entry.title_zh}`}
              onClick={() =>
                void speakText(entry.spoken_text, entry.spoken_lang, {
                  style: entry.spoken_lang === "zh-CN" ? "story_zh" : undefined,
                })
              }
              className="flex h-9 w-9 items-center justify-center rounded-full border border-[#2B241E]/20 bg-[#FAF6EE] text-[#2B241E] hover:bg-[#F6D58E]"
            >
              <Volume2 className="h-4 w-4" />
            </button>
          )}
          {entry.book_id && studioVisible(child, isBedtimeBook ? "bedtime_nest" : "storybook") && (
            <button
              type="button"
              onClick={() => onOpenStorybook(entry.book_id!, isBedtimeBook)}
              className="inline-flex items-center gap-1 rounded-full border border-[#2B241E]/25 bg-[#FFFDF8] px-3 py-1.5 text-xs font-extrabold text-[#2B241E] hover:bg-[#F3EAD8]"
            >
              <BookOpen className="h-3.5 w-3.5" /> {isBedtimeBook ? "去听晚安" : "打开绘本"}
            </button>
          )}
          {canEdit && (
            <button
              type="button"
              aria-label={`编辑里程碑${entry.title_zh}`}
              onClick={() => onEditMilestone?.(entry)}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-[#2B241E]/20 bg-[#FFFDF8] text-[#2B241E] hover:bg-[#F6D58E]"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
          )}
          {entry.milestone_id && onDeleteMilestone && (
            <ConfirmDeleteButton
              ariaLabel={`删除里程碑${entry.title_zh}`}
              onConfirmDelete={() => onDeleteMilestone(entry.milestone_id!)}
            />
          )}
        </div>
      </div>

      {photos.length > 1 && (
        <div className="grid grid-cols-3 gap-2 sm:max-w-md">
          {photos.slice(0, 9).map((url, idx) => (
            <button
              key={`${entry.id}-img-${idx}`}
              type="button"
              onClick={() => onOpenLightbox(entry, idx)}
              className="flex aspect-square items-center justify-center overflow-hidden rounded-xl border border-[#2B241E]/15 bg-[#FAF6EE]"
            >
              {failedUrls.has(url) ? (
                <TokenIllustration iconKey={entry.icon_key} size={40} />
              ) : (
                <img
                  src={url}
                  alt={`${entry.title_zh} 照片 ${idx + 1}`}
                  onError={() => markFailed(url)}
                  className="h-full w-full object-cover transition hover:scale-105"
                />
              )}
            </button>
          ))}
        </div>
      )}

      {entry.audio_url && (
        <audio controls src={entry.audio_url} className="no-print h-9 w-full max-w-md" preload="metadata" />
      )}
    </li>
  );
}
