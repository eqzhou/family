import { Download, RotateCcw } from "lucide-react";
import { type PointerEvent, type ReactElement, useEffect, useRef, useState } from "react";
import { playTapPop } from "../../speech/soundEffects";

const COLORS = ["#E04F44", "#D96B43", "#F2B01E", "#388660", "#3578B8", "#8B5CF6", "#E46C9A", "#2B241E"] as const;
const W = 480;
const H = 300;

interface Props {
  onSaveNotice: (msg: string) => void;
}

export function MirrorFreeDrawCanvas({ onSaveNotice }: Props): ReactElement {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const lastPtRef = useRef<{ x: number; y: number } | null>(null);
  const [color, setColor] = useState<string>(COLORS[0]);
  const [brushSize, setBrushSize] = useState<number>(8);

  const resetCanvas = () => {
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#FFFDF8";
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.strokeStyle = "#D96B43";
    ctx.setLineDash([8, 6]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(W / 2, 0);
    ctx.lineTo(W / 2, H);
    ctx.stroke();
    ctx.restore();
  };

  useEffect(() => {
    resetCanvas();
  }, []);

  const toCanvasPt = (e: PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * W,
      y: ((e.clientY - rect.top) / rect.height) * H,
    };
  };

  const drawMirrorStroke = (from: { x: number; y: number }, to: { x: number; y: number }) => {
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    ctx.strokeStyle = color;
    ctx.lineWidth = brushSize;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    // Original stroke
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
    // Live vertical-axis mirror stroke
    ctx.beginPath();
    ctx.moveTo(W - from.x, from.y);
    ctx.lineTo(W - to.x, to.y);
    ctx.stroke();
  };

  const handleDown = (e: PointerEvent<HTMLCanvasElement>) => {
    drawingRef.current = true;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events
    }
    const pt = toCanvasPt(e);
    lastPtRef.current = pt;
    drawMirrorStroke(pt, { x: pt.x + 0.1, y: pt.y + 0.1 });
  };

  const handleMove = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !lastPtRef.current) return;
    const pt = toCanvasPt(e);
    drawMirrorStroke(lastPtRef.current, pt);
    lastPtRef.current = pt;
  };

  const handleUp = () => {
    drawingRef.current = false;
    lastPtRef.current = null;
  };

  const handleExportPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    playTapPop();
    try {
      const dataUrl = canvas.toDataURL("image/png");
      const link = document.createElement("a");
      link.href = dataUrl;
      link.download = `mirror-art-${new Date().toISOString().slice(0, 10)}.png`;
      link.click();
      onSaveNotice("魔法镜像画已导出为 PNG 图片，快去相册里欣赏吧！");
    } catch {
      onSaveNotice("当前浏览器暂时无法导出图片，请截图留念哦。");
    }
  };

  return (
    <div className="flex w-full flex-col items-center gap-4 rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] p-4 sm:p-6">
      <p className="text-center text-sm font-extrabold text-[#2B241E]">
        在虚线左边画一笔，右边会自动长出魔法镜像画！
      </p>

      <div className="flex flex-wrap items-center justify-center gap-2">
        {COLORS.map((hex) => (
          <button
            key={hex}
            type="button"
            aria-label={`颜色 ${hex}`}
            onClick={() => { playTapPop(); setColor(hex); }}
            className={`size-8 rounded-full border-2 transition ${color === hex ? "scale-115 border-[#2B241E] ring-2 ring-[#F6D58E]" : "border-[#2B241E]/25"}`}
            style={{ backgroundColor: hex }}
          />
        ))}
        <button
          type="button"
          onClick={() => setBrushSize((s) => (s === 8 ? 16 : 8))}
          className="rounded-full border border-[#2B241E]/30 bg-[#FAF6EE] px-3 py-1 text-xs font-extrabold text-[#68594B]"
        >
          笔刷：{brushSize === 8 ? "细" : "粗"}
        </button>
      </div>

      <div className="w-full max-w-lg overflow-hidden rounded-2xl border-2 border-[#2B241E]/30 shadow-inner">
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          onPointerDown={handleDown}
          onPointerMove={handleMove}
          onPointerUp={handleUp}
          onPointerCancel={handleUp}
          className="block h-auto w-full touch-none cursor-crosshair bg-[#FFFDF8]"
        />
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => { playTapPop(); resetCanvas(); onSaveNotice("画板已清空，再画一幅新镜像画吧！"); }}
          className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#2B241E]/30 bg-[#FAF6EE] px-4 py-2 text-xs font-extrabold text-[#2B241E]"
        >
          <RotateCcw className="h-4 w-4" /> 清空重画
        </button>
        <button
          type="button"
          onClick={handleExportPng}
          className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#2B241E] bg-[#388660] px-5 py-2 text-xs font-extrabold text-white"
        >
          <Download className="h-4 w-4" /> 保存镜像作品 PNG
        </button>
      </div>
    </div>
  );
}
