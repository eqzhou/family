import { STORYBOOK_PROTAGONISTS, STORYBOOK_SETTINGS, STORYBOOK_THEMES } from "../data/storybookTemplates.ts";
import type { DrawingStyleKey } from "../data/drawingCatalog.ts";
import { getCurrentUserId } from "./userScope.ts";

export interface StorybookCreateDraft {
  readonly protagonist: string;
  readonly setting: string;
  readonly theme: string;
  readonly customIdea: string;
  readonly artStyleKey?: DrawingStyleKey;
  readonly pageCount?: 4 | 6 | 8;
  readonly includeChildProfile?: boolean;
}

export const MAX_STORY_IDEA_LENGTH = 2000;
const EMPTY_DRAFT: StorybookCreateDraft = { protagonist: "", setting: "", theme: "", customIdea: "" };
const drafts = new Map<string, StorybookCreateDraft>();
const listeners = new Set<() => void>();

function storageKey(userId: string, childId: string): string {
  return `family.storybook.draft.v1.${userId}.${childId}`;
}

function cacheKey(childId: string): string {
  return `${getCurrentUserId()}|${childId}`;
}

function listSessionKeys(): string[] {
  try {
    const keys: string[] = [];
    for (let i = 0; i < window.sessionStorage.length; i += 1) {
      const key = window.sessionStorage.key(i);
      if (key !== null) keys.push(key);
    }
    return keys;
  } catch {
    return [];
  }
}

function removeStorageKey(key: string): void {
  try {
    window.sessionStorage.removeItem(key);
  } catch {
    // Ignore storage access failures (private mode etc.)
  }
}

function restoreDraft(childId: string): StorybookCreateDraft {
  try {
    const json = window.sessionStorage.getItem(storageKey(getCurrentUserId(), childId));
    if (!json) return EMPTY_DRAFT;
    const saved: unknown = JSON.parse(json);
    if (!saved || typeof saved !== "object") return EMPTY_DRAFT;
    const fields = saved as Record<string, unknown>;
    const validStyles = new Set(["watercolor", "clay", "sticker", "guofeng", "crayon"]);
    const rawStyle = typeof fields.artStyleKey === "string" && validStyles.has(fields.artStyleKey)
      ? (fields.artStyleKey as DrawingStyleKey)
      : undefined;
    const rawPages = fields.pageCount === 4 || fields.pageCount === 6 || fields.pageCount === 8
      ? fields.pageCount
      : undefined;
    return {
      protagonist: STORYBOOK_PROTAGONISTS.find((p) => p.id === fields.protagonist)?.id ?? "",
      setting: STORYBOOK_SETTINGS.find((s) => s.id === fields.setting)?.id ?? "",
      theme: STORYBOOK_THEMES.find((t) => t === fields.theme) ?? "",
      customIdea: typeof fields.customIdea === "string" ? fields.customIdea : "",
      ...(rawStyle ? { artStyleKey: rawStyle } : {}),
      ...(rawPages ? { pageCount: rawPages } : {}),
      ...(fields.includeChildProfile === true ? { includeChildProfile: true } : {}),
    };
  } catch {
    // An unavailable browser store or an old, unreadable draft still allows editing.
    return EMPTY_DRAFT;
  }
}

export function getStorybookDraft(childId: string): StorybookCreateDraft {
  const cached = drafts.get(cacheKey(childId));
  if (cached) return cached;
  const draft = restoreDraft(childId);
  drafts.set(cacheKey(childId), draft);
  return draft;
}

export function subscribeDraft(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function hasStorybookDraft(draft: StorybookCreateDraft): boolean {
  return Boolean(draft.customIdea || draft.protagonist || draft.setting || draft.theme);
}

export function updateStorybookDraft(childId: string, patch: Partial<StorybookCreateDraft>): boolean {
  const next = { ...getStorybookDraft(childId), ...patch };
  drafts.set(cacheKey(childId), next);
  let persisted = true;
  try {
    if (hasStorybookDraft(next)) {
      window.sessionStorage.setItem(storageKey(getCurrentUserId(), childId), JSON.stringify(next));
    } else {
      window.sessionStorage.removeItem(storageKey(getCurrentUserId(), childId));
    }
  } catch {
    persisted = false;
  }
  listeners.forEach((listener) => listener());
  return persisted;
}

export function clearSubmittedDraft(childId: string, submitted: StorybookCreateDraft): void {
  // A late response must preserve edits made after submission.
  if (getStorybookDraft(childId) === submitted) updateStorybookDraft(childId, EMPTY_DRAFT);
}

/**
 * Clears the draft for one child (or all of the current user's drafts).
 * Used on logout so a different account never sees another user's draft.
 */
export function clearStorybookDraft(childId?: string): void {
  if (childId !== undefined) {
    drafts.delete(cacheKey(childId));
    removeStorageKey(storageKey(getCurrentUserId(), childId));
    return;
  }
  for (const key of listSessionKeys()) {
    if (key.startsWith(`family.storybook.draft.v1.${getCurrentUserId()}.`)) {
      removeStorageKey(key);
    }
  }
  for (const key of Array.from(drafts.keys())) {
    if (key.startsWith(`${getCurrentUserId()}|`)) {
      drafts.delete(key);
    }
  }
}
