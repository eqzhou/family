import type { StarJarSkinId, StickerPlacement, StickerSceneId } from "../types/w4a";

export const MAX_BOARD_PLACEMENTS = 60;

export function clampCoordX(xPct: number): number {
  if (!Number.isFinite(xPct)) return 50;
  return Math.round(Math.max(4, Math.min(96, xPct)) * 10) / 10;
}

export function clampCoordY(yPct: number): number {
  if (!Number.isFinite(yPct)) return 50;
  return Math.round(Math.max(6, Math.min(94, yPct)) * 10) / 10;
}

export function clampStickerScale(scale: number): number {
  if (!Number.isFinite(scale)) return 1;
  return Math.round(Math.max(0.7, Math.min(1.6, scale)) * 100) / 100;
}

export function clampStickerRotation(rotation: number): number {
  if (!Number.isFinite(rotation)) return 0;
  return Math.round(Math.max(-25, Math.min(25, rotation)));
}

export function isStarJarSkinId(value: string | undefined | null): value is StarJarSkinId {
  return value === "honey" || value === "galaxy" || value === "rainbow" || value === "moon";
}

export function pointerToBoardPct(
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number },
): { xPct: number; yPct: number } {
  if (rect.width <= 0 || rect.height <= 0) {
    return { xPct: 50, yPct: 50 };
  }
  const rawX = ((clientX - rect.left) / rect.width) * 100;
  const rawY = ((clientY - rect.top) / rect.height) * 100;
  return { xPct: clampCoordX(rawX), yPct: clampCoordY(rawY) };
}

export function appendPlacement(
  placements: StickerPlacement[],
  badgeId: string,
  scene: StickerSceneId,
  xPct = 50,
  yPct = 50,
): StickerPlacement[] {
  if (placements.length >= MAX_BOARD_PLACEMENTS) {
    return placements;
  }
  const jitter = (placements.length % 5) * 3 - 6;
  const next: StickerPlacement = {
    id: `pl_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    badge_id: badgeId,
    scene,
    x_pct: clampCoordX(xPct + jitter),
    y_pct: clampCoordY(yPct + (placements.length % 3) * 3 - 3),
    scale: 1,
    rotation: 0,
  };
  return [...placements, next];
}

export function movePlacement(
  placements: StickerPlacement[],
  placementId: string,
  xPct: number,
  yPct: number,
): StickerPlacement[] {
  return placements.map((p) =>
    p.id === placementId ? { ...p, x_pct: clampCoordX(xPct), y_pct: clampCoordY(yPct) } : p,
  );
}

export function scalePlacement(
  placements: StickerPlacement[],
  placementId: string,
  delta: number,
): StickerPlacement[] {
  return placements.map((p) =>
    p.id === placementId ? { ...p, scale: clampStickerScale(p.scale + delta) } : p,
  );
}

export function removePlacement(
  placements: StickerPlacement[],
  placementId: string,
): StickerPlacement[] {
  return placements.filter((p) => p.id !== placementId);
}
