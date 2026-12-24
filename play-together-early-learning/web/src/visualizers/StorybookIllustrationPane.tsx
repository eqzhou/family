import { Download, Loader2, RefreshCw, SlidersHorizontal } from "lucide-react";
import { type ReactElement, useEffect, useState } from "react";
import { downloadImage } from "../services/downloadImage";
import { sanitizeRepaintInstruction } from "../services/storybookUi";
import type { IllustratedStorybook, IllustratedStoryPage } from "../types/api";

interface Props {
  book: IllustratedStorybook;
  page: IllustratedStoryPage;
  isPainting: boolean;
  repaintBusy: boolean;
  repaintingPage: boolean;
  otherRepaint: boolean;
  showRepaintPrompt: boolean;
  instruction: string;
  onTogglePrompt: () => void;
  onRepaint: (instruction?: string) => void;
}

export function StorybookIllustrationPane({
  book,
  page,
  isPainting,
  repaintBusy,
  repaintingPage,
  otherRepaint,
  showRepaintPrompt,
  instruction,
  onTogglePrompt,
  onRepaint,
}: Props): ReactElement {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [page.image_url]);

  return (
    <div className="relative overflow-hidden rounded-2xl border-2 border-[#2B241E]/18 bg-[#FAF6EE]">
      {page.image_url && !imgFailed ? (
        <>
          <img
            src={page.image_url}
            alt={page.english_text}
            onError={() => setImgFailed(true)}
            className={`aspect-square w-full object-cover transition ${repaintingPage ? "opacity-55 blur-[1px]" : ""}`}
          />
          {!isPainting && (
            <div className="absolute right-2.5 top-2.5 flex items-center gap-1.5">
              <button
                type="button"
                aria-label="下载本页高清原图"
                onClick={() => void downloadImage(page.image_url!, `storybook-${book.id}-p${page.page_number}`)}
                className="inline-flex items-center gap-1 rounded-full border border-[#2B241E]/25 bg-white/92 px-2.5 py-1 text-[11px] font-extrabold text-[#2B241E]"
              >
                <Download className="h-3 w-3" /> 原图
              </button>
              <button
                type="button"
                aria-expanded={showRepaintPrompt}
                onClick={onTogglePrompt}
                className="inline-flex items-center gap-1 rounded-full border border-[#2B241E]/25 bg-white/92 px-2.5 py-1 text-[11px] font-extrabold"
              >
                <SlidersHorizontal className="h-3 w-3" /> 微调
              </button>
              <button
                type="button"
                disabled={repaintBusy}
                onClick={() => onRepaint(sanitizeRepaintInstruction(instruction))}
                className="inline-flex items-center gap-1 rounded-full border border-[#2B241E]/30 bg-white/92 px-2.5 py-1 text-[11px] font-extrabold disabled:opacity-60"
              >
                <RefreshCw className={`h-3 w-3 ${repaintingPage ? "animate-spin" : ""}`} />
                {repaintingPage ? "重绘中…" : otherRepaint ? "绘制其他页" : "重绘"}
              </button>
            </div>
          )}
        </>
      ) : (
        <div className="flex aspect-square flex-col items-center justify-center gap-3 p-6 text-center">
          {isPainting || repaintingPage ? (
            <Loader2 className="h-9 w-9 animate-spin text-[#D96B43]" />
          ) : (
            <button
              type="button"
              disabled={repaintBusy}
              onClick={() => onRepaint(sanitizeRepaintInstruction(instruction))}
              className="inline-flex items-center gap-2 rounded-full border-2 border-[#2B241E] bg-[#F6D58E] px-4 py-2 text-xs font-extrabold"
            >
              <RefreshCw className="h-4 w-4" /> 补画本页插画
            </button>
          )}
        </div>
      )}
    </div>
  );
}
