/**
 * Pure BFS scanline flood-fill for layered coloring canvas.
 * Barrier pixels are read from the protected top line-art overlay so filling stays inside outlines.
 */

export interface RgbaColor {
  r: number;
  g: number;
  b: number;
  a: number;
}

export function hexToRgba(hex: string): RgbaColor {
  const clean = hex.replace("#", "").trim();
  const full =
    clean.length === 3
      ? `${clean[0]}${clean[0]}${clean[1]}${clean[1]}${clean[2]}${clean[2]}`
      : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) {
    return { r: 242, g: 176, b: 30, a: 255 };
  }
  return {
    r: Number.parseInt(full.slice(0, 2), 16),
    g: Number.parseInt(full.slice(2, 4), 16),
    b: Number.parseInt(full.slice(4, 6), 16),
    a: 255,
  };
}

function isBarrierPixel(overlayData: Uint8ClampedArray, idx: number, alphaThreshold = 90): boolean {
  const a = overlayData[idx + 3];
  if (a < alphaThreshold) return false;
  const luminance =
    0.299 * overlayData[idx] + 0.587 * overlayData[idx + 1] + 0.114 * overlayData[idx + 2];
  return luminance < 200;
}

function colorMatches(
  data: Uint8ClampedArray,
  idx: number,
  target: RgbaColor,
  tolerance: number,
): boolean {
  return (
    Math.abs(data[idx] - target.r) <= tolerance &&
    Math.abs(data[idx + 1] - target.g) <= tolerance &&
    Math.abs(data[idx + 2] - target.b) <= tolerance &&
    Math.abs(data[idx + 3] - target.a) <= tolerance
  );
}

/**
 * Mutates `paintData` in place filling the contiguous region containing `(startX, startY)`.
 * Returns the number of filled pixels.
 */
export function floodFillRgba(
  paintData: Uint8ClampedArray,
  overlayData: Uint8ClampedArray | null,
  width: number,
  height: number,
  startX: number,
  startY: number,
  fill: RgbaColor,
  tolerance = 36,
): number {
  const sx = Math.floor(startX);
  const sy = Math.floor(startY);
  if (sx < 0 || sy < 0 || sx >= width || sy >= height) return 0;

  const startOffset = (sy * width + sx) * 4;
  if (overlayData && isBarrierPixel(overlayData, startOffset)) return 0;

  const target: RgbaColor = {
    r: paintData[startOffset],
    g: paintData[startOffset + 1],
    b: paintData[startOffset + 2],
    a: paintData[startOffset + 3],
  };
  if (
    Math.abs(target.r - fill.r) <= 2 &&
    Math.abs(target.g - fill.g) <= 2 &&
    Math.abs(target.b - fill.b) <= 2 &&
    Math.abs(target.a - fill.a) <= 2
  ) {
    return 0;
  }

  const visited = new Uint8Array(width * height);
  const stack = new Int32Array(width * height * 2);
  let sp = 0;
  visited[sy * width + sx] = 1;
  stack[sp++] = sx;
  stack[sp++] = sy;
  let filled = 0;

  while (sp > 0) {
    const y = stack[--sp];
    const x = stack[--sp];
    const pIdx = y * width + x;

    const offset = pIdx * 4;
    if (overlayData && isBarrierPixel(overlayData, offset)) continue;
    if (!colorMatches(paintData, offset, target, tolerance)) continue;

    paintData[offset] = fill.r;
    paintData[offset + 1] = fill.g;
    paintData[offset + 2] = fill.b;
    paintData[offset + 3] = fill.a;
    filled += 1;

    if (x > 0 && !visited[pIdx - 1]) {
      visited[pIdx - 1] = 1;
      stack[sp++] = x - 1;
      stack[sp++] = y;
    }
    if (x + 1 < width && !visited[pIdx + 1]) {
      visited[pIdx + 1] = 1;
      stack[sp++] = x + 1;
      stack[sp++] = y;
    }
    if (y > 0 && !visited[pIdx - width]) {
      visited[pIdx - width] = 1;
      stack[sp++] = x;
      stack[sp++] = y - 1;
    }
    if (y + 1 < height && !visited[pIdx + width]) {
      visited[pIdx + width] = 1;
      stack[sp++] = x;
      stack[sp++] = y + 1;
    }
  }
  return filled;
}

export function floodFillCanvas(
  paintCtx: CanvasRenderingContext2D,
  overlayCtx: CanvasRenderingContext2D | null,
  x: number,
  y: number,
  fillHex: string,
  tolerance = 36,
): number {
  const { width, height } = paintCtx.canvas;
  const paintImg = paintCtx.getImageData(0, 0, width, height);
  const overlayImg = overlayCtx ? overlayCtx.getImageData(0, 0, width, height) : null;
  const filled = floodFillRgba(
    paintImg.data,
    overlayImg?.data ?? null,
    width,
    height,
    x,
    y,
    hexToRgba(fillHex),
    tolerance,
  );
  if (filled > 0) paintCtx.putImageData(paintImg, 0, 0);
  return filled;
}
