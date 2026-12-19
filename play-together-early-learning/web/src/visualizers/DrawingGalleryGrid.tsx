import { Download, Expand, Mic, Volume2 } from "lucide-react";
import { type ReactElement, useState } from "react";
import { resolveArtworkStyleBadge } from "../data/drawingCatalog";
import { downloadImage } from "../services/downloadImage";
import { speakText } from "../speech/speechBridge";
import type { EarnedSticker } from "../types/api";
import { ConfirmDeleteButton } from "./ConfirmDeleteButton";
import { TokenIllustration } from "./SvgIcons";

interface Props {
  gallery: EarnedSticker[];
  showSketchMap: Record<string, boolean>;
  onToggleSketch: (stickerId: string) => void;
  onOpenLightbox: (art: EarnedSticker) => void;
  onDelete: (stickerId: string) => void;
}

export function DrawingGalleryGrid({
  gallery,
  showSketchMap,
  onToggleSketch,
  onOpenLightbox,
  onDelete,
}: Props): ReactElement {
  const [downloadError, setDownloadError] = useState("");
  const [downloadingId, setDownloadingId] = useState("");

  const saveImage = async (url: string, id: string, isSketch: boolean) => {
    if (downloadingId) return;
    setDownloadingId(id);
    setDownloadError("");
    try {
      await downloadImage(url, isSketch ? `family-sketch-${id}` : `family-drawing-${id}`);
    } catch (error: unknown) {
      setDownloadError(error instanceof Error ? error.message : "保存原图失败，请重试");
    } finally {
      setDownloadingId("");
    }
  };

  if (gallery.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-3xl border-2 border-dashed border-[#D89216]/50 bg-gradient-to-br from-[#FFF9EA] to-[#FFFDF8] p-10 text-center">
        <span className="text-5xl" aria-hidden="true">
          🎨
        </span>
        <p className="text-lg font-extrabold text-[#2B241E]">第一幅双语绘本画正在等你</p>
        <p className="max-w-md text-sm font-semibold text-[#68594B]">
          在上面选一张线稿用油漆桶填色，可免费保存手绘，也可施展魔法变成 5 种风格插画。
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
      {downloadError && (
        <p role="alert" className="col-span-full text-sm font-bold text-[#B84A24]">
          {downloadError}
        </p>
      )}
      {gallery.map((art) => {
        const showingSketch = Boolean(showSketchMap[art.id] && art.sketch_url);
        const displayUrl = showingSketch ? art.sketch_url : (art.image_url ?? art.sketch_url);
        const downloadUrl = showingSketch ? art.sketch_url : (art.image_url ?? art.sketch_url);
        return (
          <div
            key={art.id}
            className="animate-pop flex flex-col gap-3 rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] p-4 shadow-sm"
          >
            <div className="relative">
              {displayUrl ? (
                <button
                  type="button"
                  onClick={() => onOpenLightbox(art)}
                  className="group relative block w-full overflow-hidden rounded-2xl border border-[#2B241E]/15"
                >
                  <img
                    src={displayUrl}
                    alt={art.english_phrase}
                    className="aspect-square w-full object-cover transition group-hover:scale-[1.02]"
                  />
                  <span className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-black/50 px-2.5 py-1 text-[11px] font-bold text-white backdrop-blur-xs">
                    <Expand className="h-3 w-3" /> 对比/编辑
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onOpenLightbox(art)}
                  className="flex aspect-square w-full flex-col items-center justify-center gap-2 rounded-2xl border border-[#2B241E]/15 bg-[#FAF6EE]"
                >
                  <TokenIllustration iconKey={art.icon_key} size={112} tintHex={art.color_hex} />
                  <span className="text-xs font-bold text-[#68594B]">水彩贴纸纪念卡</span>
                </button>
              )}
              <div className="pointer-events-none absolute left-2.5 top-2.5 flex items-center gap-1">
                <span className="rounded-full bg-[#FFFDF8]/92 px-2 py-0.5 text-[10px] font-extrabold text-[#7D520A] shadow-xs">
                  {showingSketch ? "手绘原稿" : resolveArtworkStyleBadge(art.model_used)}
                </span>
                {art.audio_url && (
                  <span className="inline-flex items-center gap-0.5 rounded-full bg-[#EBF3FA] px-2 py-0.5 text-[10px] font-extrabold text-[#204E7A]">
                    <Mic className="h-2.5 w-2.5" /> 解说
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => void speakText(art.english_phrase, "en-US")}
                className="inline-flex items-center gap-1.5 text-left text-base font-extrabold text-[#2B241E]"
              >
                <Volume2 className="h-4 w-4 shrink-0 text-[#388660]" />
                <span>{art.english_phrase}</span>
              </button>
              <div className="flex flex-wrap items-center gap-1.5">
                {downloadUrl && (
                  <button
                    type="button"
                    disabled={Boolean(downloadingId)}
                    onClick={() => void saveImage(downloadUrl, art.id, showingSketch)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#2B241E]/30 px-2 py-1 text-xs font-bold disabled:opacity-50"
                  >
                    <Download className="h-3.5 w-3.5" />
                    {downloadingId === art.id ? "保存中…" : showingSketch ? "下载原稿" : "下载成品"}
                  </button>
                )}
                {art.image_url && art.sketch_url && (
                  <button
                    type="button"
                    onClick={() => onToggleSketch(art.id)}
                    className="rounded-lg border border-[#2B241E]/30 bg-[#FAF6EE] px-2.5 py-1 text-xs font-bold"
                  >
                    {showingSketch ? "看 AI 成品" : "看手绘原稿"}
                  </button>
                )}
                <ConfirmDeleteButton
                  ariaLabel="删除作品"
                  onConfirmDelete={() => onDelete(art.id)}
                />
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
