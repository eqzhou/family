import { Download, Volume2 } from "lucide-react";
import { type ReactElement, useState } from "react";
import { downloadImage } from "../services/downloadImage";
import { speakText } from "../speech/speechBridge";
import type { EarnedSticker } from "../types/api";
import { ConfirmDeleteButton } from "./ConfirmDeleteButton";
import { TokenIllustration } from "./SvgIcons";

interface Props {
  gallery: EarnedSticker[];
  showSketchMap: Record<string, boolean>;
  onToggleSketch: (stickerId: string) => void;
  onDelete: (stickerId: string) => void;
}

export function DrawingGalleryGrid({
  gallery,
  showSketchMap,
  onToggleSketch,
  onDelete,
}: Props): ReactElement {
  const [downloadError, setDownloadError] = useState("");
  const [downloadingId, setDownloadingId] = useState("");
  const saveImage = async (url: string, id: string) => {
    if (downloadingId) return;
    setDownloadingId(id);
    setDownloadError("");
    try { await downloadImage(url, `family-drawing-${id}`); }
    catch (error: unknown) { setDownloadError(error instanceof Error ? error.message : "保存原图失败，请重试"); }
    finally { setDownloadingId(""); }
  };
  if (gallery.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-3xl border-2 border-dashed border-[#D89216]/50 bg-gradient-to-br from-[#FFF9EA] to-[#FFFDF8] p-10 text-center">
        <span className="text-5xl" aria-hidden="true">
          🎨
        </span>
        <p className="text-lg font-extrabold text-[#2B241E]">第一幅双语水彩画正在等你</p>
        <p className="max-w-md text-sm font-semibold text-[#68594B]">
          在上面随手涂几笔，或点选英文词块说一句画面想法，再点「施展魔法」，完成的画作会珍藏进这间小小画册。
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
      {downloadError && <p role="alert" className="col-span-full text-sm font-bold text-[#B84A24]">{downloadError}</p>}
      {gallery.map((art) => {
        const showingSketch = Boolean(showSketchMap[art.id] && art.sketch_url);
        const displayUrl = showingSketch ? art.sketch_url : (art.image_url ?? art.sketch_url);
        const downloadUrl = art.image_url ?? art.sketch_url;
        return (
          <div
            key={art.id}
            className="animate-pop flex flex-col gap-3 rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] p-4 shadow-sm"
          >
            {displayUrl ? (
              <img
                src={displayUrl}
                alt={art.english_phrase}
                onClick={() => void speakText(art.english_phrase, "en-US")}
                className="aspect-square w-full cursor-pointer rounded-2xl border border-[#2B241E]/15 object-cover"
              />
            ) : (
              <button
                type="button"
                onClick={() => void speakText(art.english_phrase, "en-US")}
                className="flex aspect-square w-full flex-col items-center justify-center gap-2 rounded-2xl border border-[#2B241E]/15 bg-[#FAF6EE]"
              >
                <TokenIllustration iconKey={art.icon_key} size={112} tintHex={art.color_hex} />
                <span className="text-xs font-bold text-[#68594B]">水彩贴纸纪念卡</span>
              </button>
            )}
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => void speakText(art.english_phrase, "en-US")}
                className="inline-flex items-center gap-1.5 text-left text-base font-extrabold text-[#2B241E]"
              >
                <Volume2 className="h-4 w-4 shrink-0 text-[#388660]" />
                <span>{art.english_phrase}</span>
              </button>
              <div className="flex items-center gap-1.5">
                {downloadUrl && <button type="button" disabled={Boolean(downloadingId)}
                  onClick={() => void saveImage(downloadUrl, art.id)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#2B241E]/30 px-2 py-1 text-xs font-bold disabled:opacity-50">
                  <Download className="h-3.5 w-3.5" />{downloadingId === art.id ? "保存中…" : "下载保存原图"}
                </button>}
                {art.image_url && art.sketch_url && (
                  <button
                    type="button"
                    onClick={() => onToggleSketch(art.id)}
                    className="rounded-lg border border-[#2B241E]/30 bg-[#FAF6EE] px-2.5 py-1 text-xs font-bold"
                  >
                    {showingSketch ? "看 AI 水彩画" : "看手绘原稿"}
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
