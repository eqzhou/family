import { getCurrentUserId } from "./userScope.ts";

export interface DrawingDraftState {
  paintDataUrl: string;
  templateId: string;
  customLineartUrl: string;
  updatedAt: number;
}

function keyFor(childId: string): string {
  return `family.drawing.draft.v1.${getCurrentUserId()}.${childId}`;
}

export function loadDrawingDraft(childId: string): DrawingDraftState | null {
  try {
    const raw = window.localStorage.getItem(keyFor(childId));
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    const rec = parsed as Record<string, unknown>;
    if (typeof rec.paintDataUrl !== "string") return null;
    return {
      paintDataUrl: rec.paintDataUrl,
      templateId: typeof rec.templateId === "string" ? rec.templateId : "",
      customLineartUrl: typeof rec.customLineartUrl === "string" ? rec.customLineartUrl : "",
      updatedAt: typeof rec.updatedAt === "number" ? rec.updatedAt : Date.now(),
    };
  } catch {
    return null;
  }
}

export function saveDrawingDraft(childId: string, state: Omit<DrawingDraftState, "updatedAt">): boolean {
  try {
    const payload: DrawingDraftState = { ...state, updatedAt: Date.now() };
    window.localStorage.setItem(keyFor(childId), JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function clearDrawingDraft(childId: string): void {
  try {
    window.localStorage.removeItem(keyFor(childId));
  } catch {
    // Ignore private mode / quota errors.
  }
}
