import type { DrawingBrushTexture, DrawingTool } from "../data/drawingCatalog";

export const DRAWING_CANVAS_SIZE = 640;
export const DRAWING_PAPER_COLOR = "#FFFDF8";

export function convertWhiteBgToTransparentInk(ctx: CanvasRenderingContext2D, size: number): void {
  const img = ctx.getImageData(0, 0, size, size);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    if (lum > 215) {
      d[i + 3] = 0;
    } else {
      d[i] = 43;
      d[i + 1] = 36;
      d[i + 2] = 30;
      d[i + 3] = Math.min(255, Math.round((235 - lum) * 2.2));
    }
  }
  ctx.putImageData(img, 0, 0);
}

export function drawBrushStrokeSegment(
  ctx: CanvasRenderingContext2D,
  from: { x: number; y: number },
  to: { x: number; y: number },
  opts: {
    tool: DrawingTool;
    texture: DrawingBrushTexture;
    color: string;
    brushSize: number;
    hueRef: { current: number };
  },
): void {
  const { tool, texture, color, brushSize, hueRef } = opts;
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (tool === "eraser") {
    ctx.strokeStyle = DRAWING_PAPER_COLOR;
    ctx.lineWidth = brushSize * 2;
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
    ctx.restore();
    return;
  }
  if (texture === "crayon") {
    ctx.fillStyle = color;
    const dist = Math.hypot(to.x - from.x, to.y - from.y);
    const steps = Math.max(1, Math.ceil(dist / 3));
    for (let i = 0; i <= steps; i += 1) {
      const bx = from.x + ((to.x - from.x) * i) / steps;
      const by = from.y + ((to.y - from.y) * i) / steps;
      for (let k = 0; k < 6; k += 1) {
        ctx.globalAlpha = 0.25 + Math.random() * 0.45;
        const r = 1.4 + Math.random() * 2.2;
        ctx.beginPath();
        ctx.arc(
          bx + (Math.random() - 0.5) * brushSize,
          by + (Math.random() - 0.5) * brushSize,
          r,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
    }
    ctx.restore();
    return;
  }
  if (texture === "watercolor") {
    ctx.globalAlpha = 0.24;
    ctx.strokeStyle = color;
    ctx.lineWidth = brushSize * 1.6;
  } else if (texture === "rainbow") {
    hueRef.current = (hueRef.current + 6) % 360;
    ctx.strokeStyle = `hsl(${hueRef.current}, 88%, 56%)`;
    ctx.lineWidth = brushSize;
  } else {
    ctx.strokeStyle = color;
    ctx.lineWidth = brushSize;
  }
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(to.x, to.y);
  ctx.stroke();
  ctx.restore();
}

export function exportMergedCanvasPng(
  paint: HTMLCanvasElement,
  overlay: HTMLCanvasElement | null,
): string | undefined {
  const merged = document.createElement("canvas");
  merged.width = DRAWING_CANVAS_SIZE;
  merged.height = DRAWING_CANVAS_SIZE;
  const ctx = merged.getContext("2d");
  if (!ctx) return undefined;
  ctx.drawImage(paint, 0, 0);
  if (overlay) ctx.drawImage(overlay, 0, 0);
  return merged.toDataURL("image/png");
}

export function openPrintableLineartWindow(overlay: HTMLCanvasElement): void {
  const sheet = document.createElement("canvas");
  sheet.width = DRAWING_CANVAS_SIZE;
  sheet.height = DRAWING_CANVAS_SIZE;
  const ctx = sheet.getContext("2d");
  if (!ctx) return;
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, DRAWING_CANVAS_SIZE, DRAWING_CANVAS_SIZE);
  ctx.drawImage(overlay, 0, 0);
  const dataUrl = sheet.toDataURL("image/png");
  const win = window.open("", "_blank", "width=800,height=900");
  if (!win) return;
  win.opener = null;
  win.document.write(
    `<!doctype html><html><head><title>A4 涂色线稿打印</title><style>body{margin:0;padding:18mm;text-align:center;font-family:sans-serif;}img{width:100%;max-width:170mm;border:1px solid #ddd;}@media print{button{display:none;}}</style></head><body><button onclick="window.print()" style="margin-bottom:12px;padding:8px 20px;">打印 A4 涂色纸</button><br/><img src="${dataUrl}" /></body></html>`,
  );
  win.document.close();
}
