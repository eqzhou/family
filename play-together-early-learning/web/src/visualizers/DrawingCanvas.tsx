import { Printer } from "lucide-react";
import {
  type PointerEvent,
  type ReactElement,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import {
  DRAWING_TEMPLATES,
  type DrawingBrushTexture,
  type DrawingTool,
} from "../data/drawingCatalog";
import { drawColoringTemplate } from "../data/drawingTemplateArt";
import {
  convertWhiteBgToTransparentInk,
  DRAWING_CANVAS_SIZE,
  DRAWING_PAPER_COLOR,
  drawBrushStrokeSegment,
  exportMergedCanvasPng,
  openPrintableLineartWindow,
} from "../services/drawingCanvasOps";
import { clearDrawingDraft, loadDrawingDraft, saveDrawingDraft } from "../services/drawingDraft";
import { floodFillCanvas } from "../services/drawingFloodFill";
import { DrawingToolbar } from "./DrawingToolbar";

export interface DrawingCanvasHandle {
  exportPngDataUrl: () => string | undefined;
  loadAiLineartUrl: (url: string) => void;
  printLineart: () => void;
}

interface Props {
  childId: string;
  canvasRef: React.Ref<DrawingCanvasHandle>;
  onTemplatePicked?: (suggestedIdea: string) => void;
}

const MAX_HISTORY = 14;

export function DrawingCanvas({ childId, canvasRef, onTemplatePicked }: Props): ReactElement {
  const paintRef = useRef<HTMLCanvasElement | null>(null);
  const overlayRef = useRef<HTMLCanvasElement | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const lastPtRef = useRef<{ x: number; y: number } | null>(null);
  const hueRef = useRef(0);
  const strokeCountRef = useRef(0);
  const undoRef = useRef<ImageData[]>([]);
  const redoRef = useRef<ImageData[]>([]);
  const saveTimerRef = useRef<number | null>(null);

  const [color, setColor] = useState("#F2B01E");
  const [tool, setTool] = useState<DrawingTool>("brush");
  const [texture, setTexture] = useState<DrawingBrushTexture>("round");
  const [brushSize, setBrushSize] = useState(16);
  const [selectedStamp, setSelectedStamp] = useState("⭐");
  const [templateId, setTemplateId] = useState("");
  const [customLineartUrl, setCustomLineartUrl] = useState("");
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);

  const syncHistoryFlags = () => {
    setCanUndo(undoRef.current.length > 1);
    setCanRedo(redoRef.current.length > 0);
  };

  const persistDraftSoon = useCallback(
    (nextTpl: string, nextLineart: string) => {
      if (saveTimerRef.current !== null) window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = window.setTimeout(() => {
        const paint = paintRef.current;
        if (!paint) return;
        saveDrawingDraft(childId, {
          paintDataUrl: paint.toDataURL("image/png"),
          templateId: nextTpl,
          customLineartUrl: nextLineart,
        });
      }, 320);
    },
    [childId],
  );

  const renderOverlayTemplate = useCallback((tplId: string) => {
    const ctx = overlayRef.current?.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, DRAWING_CANVAS_SIZE, DRAWING_CANVAS_SIZE);
    if (tplId) drawColoringTemplate(ctx, tplId);
  }, []);

  const renderOverlayImageUrl = useCallback((url: string, isCancelled?: () => boolean) => {
    const ctx = overlayRef.current?.getContext("2d");
    if (!ctx || !url) return;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      if (isCancelled?.()) return;
      ctx.clearRect(0, 0, DRAWING_CANVAS_SIZE, DRAWING_CANVAS_SIZE);
      ctx.drawImage(img, 0, 0, DRAWING_CANVAS_SIZE, DRAWING_CANVAS_SIZE);
      convertWhiteBgToTransparentInk(ctx, DRAWING_CANVAS_SIZE);
    };
    img.src = url;
  }, []);

  const pushSnapshot = useCallback(
    (nextTpl = templateId, nextLineart = customLineartUrl) => {
      const ctx = paintRef.current?.getContext("2d");
      if (!ctx) return;
      undoRef.current = [
        ...undoRef.current.slice(-(MAX_HISTORY - 1)),
        ctx.getImageData(0, 0, DRAWING_CANVAS_SIZE, DRAWING_CANVAS_SIZE),
      ];
      redoRef.current = [];
      syncHistoryFlags();
      persistDraftSoon(nextTpl, nextLineart);
    },
    [templateId, customLineartUrl, persistDraftSoon],
  );

  const resetPaintLayer = useCallback(() => {
    const ctx = paintRef.current?.getContext("2d");
    if (!ctx) return;
    activePointerIdRef.current = null;
    lastPtRef.current = null;
    strokeCountRef.current = 0;
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.fillStyle = DRAWING_PAPER_COLOR;
    ctx.fillRect(0, 0, DRAWING_CANVAS_SIZE, DRAWING_CANVAS_SIZE);
    ctx.restore();
    undoRef.current = [ctx.getImageData(0, 0, DRAWING_CANVAS_SIZE, DRAWING_CANVAS_SIZE)];
    redoRef.current = [];
    syncHistoryFlags();
  }, []);

  useEffect(() => {
    let cancelled = false;
    resetPaintLayer();
    const draft = loadDrawingDraft(childId);
    if (draft) {
      setTemplateId(draft.templateId);
      setCustomLineartUrl(draft.customLineartUrl);
      if (draft.customLineartUrl) renderOverlayImageUrl(draft.customLineartUrl, () => cancelled);
      else renderOverlayTemplate(draft.templateId);
      const paintCtx = paintRef.current?.getContext("2d");
      if (paintCtx && draft.paintDataUrl.startsWith("data:image/png")) {
        const img = new Image();
        img.onload = () => {
          if (cancelled) return;
          paintCtx.drawImage(img, 0, 0, DRAWING_CANVAS_SIZE, DRAWING_CANVAS_SIZE);
          strokeCountRef.current = 1;
          undoRef.current = [paintCtx.getImageData(0, 0, DRAWING_CANVAS_SIZE, DRAWING_CANVAS_SIZE)];
          syncHistoryFlags();
        };
        img.src = draft.paintDataUrl;
      }
    } else {
      setTemplateId("");
      setCustomLineartUrl("");
      renderOverlayTemplate("");
    }
    return () => {
      cancelled = true;
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
    };
  }, [childId, resetPaintLayer, renderOverlayImageUrl, renderOverlayTemplate]);

  useImperativeHandle(canvasRef, () => ({
    exportPngDataUrl: () => {
      const paint = paintRef.current;
      if (!paint || (!templateId && !customLineartUrl && strokeCountRef.current <= 0)) {
        return undefined;
      }
      return exportMergedCanvasPng(paint, overlayRef.current);
    },
    loadAiLineartUrl: (url: string) => {
      resetPaintLayer();
      setTemplateId("");
      setCustomLineartUrl(url);
      renderOverlayImageUrl(url);
      persistDraftSoon("", url);
    },
    printLineart: () => {
      if (overlayRef.current) openPrintableLineartWindow(overlayRef.current);
    },
  }));

  const toCanvasCoords = (e: PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * DRAWING_CANVAS_SIZE,
      y: ((e.clientY - rect.top) / rect.height) * DRAWING_CANVAS_SIZE,
    };
  };

  const handlePointerDown = (e: PointerEvent<HTMLCanvasElement>) => {
    const paintCtx = paintRef.current?.getContext("2d");
    const overlayCtx = overlayRef.current?.getContext("2d") ?? null;
    if (!paintCtx) return;
    const pt = toCanvasCoords(e);
    if (tool === "bucket") {
      if (floodFillCanvas(paintCtx, overlayCtx, pt.x, pt.y, color, 38) > 0) {
        strokeCountRef.current += 1;
        pushSnapshot();
      }
      return;
    }
    if (tool === "stamp") {
      paintCtx.save();
      paintCtx.font = `${Math.max(36, brushSize * 3)}px sans-serif`;
      paintCtx.textAlign = "center";
      paintCtx.textBaseline = "middle";
      paintCtx.fillText(selectedStamp, pt.x, pt.y);
      paintCtx.restore();
      strokeCountRef.current += 1;
      pushSnapshot();
      return;
    }
    if (activePointerIdRef.current !== null) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    activePointerIdRef.current = e.pointerId;
    lastPtRef.current = pt;
    drawBrushStrokeSegment(paintCtx, pt, { x: pt.x + 0.1, y: pt.y + 0.1 }, { tool, texture, color, brushSize, hueRef });
  };

  const handlePointerMove = (e: PointerEvent<HTMLCanvasElement>) => {
    if (activePointerIdRef.current !== e.pointerId || !lastPtRef.current) return;
    const paintCtx = paintRef.current?.getContext("2d");
    if (!paintCtx) return;
    const pt = toCanvasCoords(e);
    drawBrushStrokeSegment(paintCtx, lastPtRef.current, pt, { tool, texture, color, brushSize, hueRef });
    lastPtRef.current = pt;
  };

  const handlePointerUp = (e: PointerEvent<HTMLCanvasElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    activePointerIdRef.current = null;
    lastPtRef.current = null;
    strokeCountRef.current += 1;
    pushSnapshot();
  };

  const handleUndo = () => {
    const ctx = paintRef.current?.getContext("2d");
    if (!ctx || undoRef.current.length <= 1) return;
    const current = undoRef.current.pop();
    if (current) redoRef.current.push(current);
    const prev = undoRef.current[undoRef.current.length - 1];
    if (prev) ctx.putImageData(prev, 0, 0);
    syncHistoryFlags();
    persistDraftSoon(templateId, customLineartUrl);
  };

  const handleRedo = () => {
    const ctx = paintRef.current?.getContext("2d");
    if (!ctx || redoRef.current.length === 0) return;
    const next = redoRef.current.pop();
    if (!next) return;
    undoRef.current.push(next);
    ctx.putImageData(next, 0, 0);
    strokeCountRef.current += 1;
    syncHistoryFlags();
    persistDraftSoon(templateId, customLineartUrl);
  };

  const handleClear = () => {
    resetPaintLayer();
    setTemplateId("");
    setCustomLineartUrl("");
    renderOverlayTemplate("");
    clearDrawingDraft(childId);
  };

  const hasLineart = Boolean(templateId || customLineartUrl);

  return (
    <div className="flex w-full flex-col gap-3">
      <DrawingToolbar
        color={color} tool={tool} texture={texture} brushSize={brushSize}
        selectedStamp={selectedStamp} canUndo={canUndo} canRedo={canRedo}
        onSelectColor={setColor} onSelectTool={setTool} onSelectTexture={setTexture}
        onSelectSize={setBrushSize} onSelectStamp={setSelectedStamp}
        onUndo={handleUndo} onRedo={handleRedo} onClearConfirm={handleClear}
      />

      <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold text-[#68594B]">
        <span>15 张线稿底稿（顶层保护，油漆桶一键填色）：</span>
        {DRAWING_TEMPLATES.map((tpl) => (
          <button
            key={tpl.id}
            type="button"
            aria-pressed={templateId === tpl.id && !customLineartUrl}
            onClick={() => {
              resetPaintLayer();
              setCustomLineartUrl("");
              setTemplateId(tpl.id);
              renderOverlayTemplate(tpl.id);
              persistDraftSoon(tpl.id, "");
              onTemplatePicked?.(tpl.idea);
            }}
            className={`rounded-full border px-2.5 py-1 transition ${
              templateId === tpl.id && !customLineartUrl
                ? "border-[#2B241E] bg-[#F6D58E] text-[#2B241E]"
                : "border-[#2B241E]/25 bg-[#FFFDF8] text-[#2B241E] hover:bg-[#FFF5DC]"
            }`}
          >
            {tpl.emoji} {tpl.label}
          </button>
        ))}
        {hasLineart && (
          <button
            type="button"
            onClick={() => overlayRef.current && openPrintableLineartWindow(overlayRef.current)}
            className="inline-flex items-center gap-1 rounded-full border border-[#388660] bg-[#EBF7F0] px-3 py-1 text-[#225C3E] hover:bg-[#DDF2E5]"
          >
            <Printer className="h-3.5 w-3.5" /> A4 打印线稿
          </button>
        )}
      </div>

      <div className="relative mx-auto aspect-square w-full max-w-[520px] overflow-hidden rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] shadow-inner">
        <canvas
          ref={paintRef} width={DRAWING_CANVAS_SIZE} height={DRAWING_CANVAS_SIZE}
          onPointerDown={handlePointerDown} onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp} onPointerCancel={handlePointerUp}
          className="absolute inset-0 h-full w-full cursor-crosshair touch-none"
        />
        <canvas
          ref={overlayRef} width={DRAWING_CANVAS_SIZE} height={DRAWING_CANVAS_SIZE}
          aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full"
        />
      </div>
    </div>
  );
}
