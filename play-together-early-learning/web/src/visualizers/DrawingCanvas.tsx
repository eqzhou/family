import { Eraser, RotateCcw, Trash2 } from "lucide-react";
import {
  type PointerEvent,
  type ReactElement,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";

export interface DrawingCanvasHandle {
  exportPngDataUrl: () => string | undefined;
}

interface Props {
  canvasRef: React.Ref<DrawingCanvasHandle>;
  onTemplatePicked?: (suggestedIdea: string) => void;
}

const PALETTE = [
  { name: "画笔黑", hex: "#2B241E" },
  { name: "草莓红", hex: "#E04F44" },
  { name: "暖阳黄", hex: "#F2B01E" },
  { name: "天空蓝", hex: "#3578B8" },
  { name: "青草绿", hex: "#3E8E68" },
  { name: "蜜桃粉", hex: "#E46C9A" },
  { name: "香芋紫", hex: "#7F5DC7" },
  { name: "树干棕", hex: "#8E5B3A" },
] as const;

const PAPER_COLOR = "#FFFDF8";

function drawGuideTemplate(ctx: CanvasRenderingContext2D, kind: string): void {
  ctx.save();
  ctx.strokeStyle = "#B8AA99";
  ctx.lineWidth = 4;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.setLineDash([8, 8]);

  if (kind === "duck") {
    // Smiling sun in upper right
    ctx.beginPath();
    ctx.arc(525, 115, 42, 0, Math.PI * 2);
    ctx.stroke();
    // Pond water & lotus pad
    ctx.beginPath();
    ctx.ellipse(320, 495, 235, 62, 0, 0, Math.PI * 2);
    ctx.stroke();
    // Two cute ducklings with heads, beaks, curved bodies, wings, and tails
    for (const [cx, dir] of [
      [225, 1],
      [415, -1],
    ] as const) {
      // Head
      ctx.beginPath();
      ctx.arc(cx, 315, 40, 0, Math.PI * 2);
      ctx.stroke();
      // Beak
      ctx.beginPath();
      ctx.moveTo(cx + dir * 36, 310);
      ctx.lineTo(cx + dir * 64, 320);
      ctx.lineTo(cx + dir * 36, 332);
      ctx.closePath();
      ctx.stroke();
      // Plump body + tail tip
      ctx.beginPath();
      ctx.ellipse(cx - dir * 18, 412, 68, 46, 0, 0, Math.PI * 2);
      ctx.stroke();
      // Little wing curve
      ctx.beginPath();
      ctx.arc(cx - dir * 18, 410, 32, 0.2 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    }
  } else if (kind === "rabbit") {
    // Long bunny ears with inner ear outlines
    ctx.beginPath();
    ctx.ellipse(275, 185, 26, 78, -0.14, 0, Math.PI * 2);
    ctx.ellipse(365, 185, 26, 78, 0.14, 0, Math.PI * 2);
    ctx.stroke();
    // Round head
    ctx.beginPath();
    ctx.arc(320, 312, 76, 0, Math.PI * 2);
    ctx.stroke();
    // Cozy pear-shaped sitting body
    ctx.beginPath();
    ctx.ellipse(320, 465, 86, 92, 0, 0, Math.PI * 2);
    ctx.stroke();
    // Fluffy side tail & ground grass arc
    ctx.beginPath();
    ctx.arc(416, 498, 26, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(90, 555);
    ctx.quadraticCurveTo(320, 520, 550, 555);
    ctx.stroke();
  } else if (kind === "rainbow") {
    // Rainbow bands
    for (const r of [245, 205, 165, 125]) {
      ctx.beginPath();
      ctx.arc(320, 440, r, Math.PI, 0);
      ctx.stroke();
    }
    // Fluffy clouds at both bases
    for (const baseX of [130, 510]) {
      ctx.beginPath();
      ctx.arc(baseX - 36, 455, 34, 0, Math.PI * 2);
      ctx.arc(baseX, 438, 42, 0, Math.PI * 2);
      ctx.arc(baseX + 38, 455, 34, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Rolling hills below
    ctx.beginPath();
    ctx.moveTo(50, 560);
    ctx.quadraticCurveTo(210, 495, 340, 550);
    ctx.quadraticCurveTo(470, 500, 590, 560);
    ctx.stroke();
  }
  ctx.restore();
}

export function DrawingCanvas({ canvasRef, onTemplatePicked }: Props): ReactElement {
  const domRef = useRef<HTMLCanvasElement | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const lastPtRef = useRef<{ x: number; y: number } | null>(null);
  const strokeCountRef = useRef(0);
  const hasTemplateRef = useRef(false);
  const historyRef = useRef<ImageData[]>([]);
  const [color, setColor] = useState<string>("#F2B01E");
  const [brushSize, setBrushSize] = useState<number>(16);
  const [eraser, setEraser] = useState<boolean>(false);

  const resetPaper = (template?: string) => {
    const canvas = domRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    activePointerIdRef.current = null;
    lastPtRef.current = null;
    strokeCountRef.current = 0;
    ctx.fillStyle = PAPER_COLOR;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (template) {
      drawGuideTemplate(ctx, template);
      hasTemplateRef.current = true;
    } else {
      hasTemplateRef.current = false;
    }
    historyRef.current = [ctx.getImageData(0, 0, canvas.width, canvas.height)];
  };

  useEffect(() => {
    resetPaper();
  }, []);

  useImperativeHandle(canvasRef, () => ({
    exportPngDataUrl: () => {
      if (!domRef.current || (!hasTemplateRef.current && strokeCountRef.current <= 0)) {
        return undefined;
      }
      return domRef.current.toDataURL("image/png");
    },
  }));

  const toCanvasCoords = (e: PointerEvent<HTMLCanvasElement>): { x: number; y: number } => {
    const canvas = domRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handlePointerDown = (e: PointerEvent<HTMLCanvasElement>) => {
    if (activePointerIdRef.current !== null) return;
    const canvas = domRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    activePointerIdRef.current = e.pointerId;

    const pt = toCanvasCoords(e);
    lastPtRef.current = pt;
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = eraser ? PAPER_COLOR : color;
    ctx.lineWidth = eraser ? brushSize * 2 : brushSize;
    ctx.lineTo(pt.x + 0.1, pt.y + 0.1);
    ctx.stroke();
  };

  const handlePointerMove = (e: PointerEvent<HTMLCanvasElement>) => {
    if (activePointerIdRef.current !== e.pointerId || !domRef.current || !lastPtRef.current) {
      return;
    }
    const ctx = domRef.current.getContext("2d");
    if (!ctx) return;
    const pt = toCanvasCoords(e);
    ctx.beginPath();
    ctx.moveTo(lastPtRef.current.x, lastPtRef.current.y);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
    lastPtRef.current = pt;
  };

  const handlePointerUp = (e: PointerEvent<HTMLCanvasElement>) => {
    if (activePointerIdRef.current !== e.pointerId || !domRef.current) return;
    activePointerIdRef.current = null;
    lastPtRef.current = null;
    strokeCountRef.current += 1;
    const ctx = domRef.current.getContext("2d");
    if (ctx) {
      historyRef.current = [
        ...historyRef.current.slice(-12),
        ctx.getImageData(0, 0, domRef.current.width, domRef.current.height),
      ];
    }
  };

  const handleUndo = () => {
    const canvas = domRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || historyRef.current.length <= 1) return;
    historyRef.current.pop();
    strokeCountRef.current = Math.max(0, strokeCountRef.current - 1);
    const prev = historyRef.current[historyRef.current.length - 1];
    if (prev) ctx.putImageData(prev, 0, 0);
  };

  return (
    <div className="flex w-full flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#FAF6EE] p-3">
        <div className="flex flex-wrap items-center gap-2">
          {PALETTE.map((sw) => (
            <button
              key={sw.hex}
              type="button"
              aria-label={sw.name}
              onClick={() => {
                setEraser(false);
                setColor(sw.hex);
              }}
              className={`h-9 w-9 rounded-full border-2 transition ${
                !eraser && color === sw.hex
                  ? "scale-115 border-[#2B241E] ring-2 ring-[#D96B43]"
                  : "border-[#2B241E]/40"
              }`}
              style={{ backgroundColor: sw.hex }}
            />
          ))}
          <button
            type="button"
            onClick={() => setEraser((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-xl border-2 border-[#2B241E] px-3 py-1.5 text-xs font-extrabold ${
              eraser ? "bg-[#F6D58E]" : "bg-[#FFFDF8]"
            }`}
          >
            <Eraser className="h-4 w-4" /> 橡皮
          </button>
        </div>

        <div className="flex items-center gap-2">
          {[8, 16, 28].map((sz, i) => (
            <button
              key={sz}
              type="button"
              onClick={() => setBrushSize(sz)}
              className={`rounded-xl border border-[#2B241E]/40 px-2.5 py-1 text-xs font-bold ${
                brushSize === sz ? "bg-[#2B241E] text-white" : "bg-[#FFFDF8]"
              }`}
            >
              {["细笔", "中笔", "粗刷"][i]}
            </button>
          ))}
          <button
            type="button"
            onClick={handleUndo}
            className="inline-flex items-center gap-1 rounded-xl border border-[#2B241E]/40 bg-[#FFFDF8] px-2.5 py-1 text-xs font-bold"
          >
            <RotateCcw className="h-3.5 w-3.5" /> 撤销
          </button>
          <button
            type="button"
            onClick={() => resetPaper()}
            className="inline-flex items-center gap-1 rounded-xl border border-[#2B241E]/40 bg-[#FFFDF8] px-2.5 py-1 text-xs font-bold text-[#D96B43]"
          >
            <Trash2 className="h-3.5 w-3.5" /> 清空
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-[#68594B]">
        <span>零基础涂色底稿：</span>
        {[
          { id: "duck", label: "两只小鸭池塘底稿", idea: "two yellow ducks by a sunny pond" },
          { id: "rabbit", label: "长耳小兔底稿", idea: "one cute pink rabbit in a flower garden" },
          { id: "rainbow", label: "彩虹云朵底稿", idea: "a bright rainbow over green hills" },
        ].map((tpl) => (
          <button
            key={tpl.id}
            type="button"
            onClick={() => {
              resetPaper(tpl.id);
              onTemplatePicked?.(tpl.idea);
            }}
            className="rounded-full border border-[#2B241E]/30 bg-[#FFFDF8] px-3 py-1 text-[#2B241E] hover:bg-[#F6D58E]"
          >
            + {tpl.label}
          </button>
        ))}
      </div>

      <div className="overflow-hidden rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] shadow-inner">
        <canvas
          ref={domRef}
          width={640}
          height={640}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="aspect-square w-full max-w-[520px] mx-auto block cursor-crosshair touch-none"
        />
      </div>
    </div>
  );
}
