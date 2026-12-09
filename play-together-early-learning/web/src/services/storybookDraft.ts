import { STORYBOOK_PROTAGONISTS, STORYBOOK_SETTINGS, STORYBOOK_THEMES } from "../data/storybookTemplates.ts";

export interface StorybookCreateDraft {
  readonly protagonist: string;
  readonly setting: string;
  readonly theme: string;
  readonly customIdea: string;
}

export const MAX_STORY_IDEA_LENGTH = 2000;
const EMPTY_DRAFT: StorybookCreateDraft = { protagonist: "", setting: "", theme: "", customIdea: "" };
const drafts = new Map<string, StorybookCreateDraft>();
const listeners = new Set<() => void>();

function storageKey(childId: string): string {
  return `family.storybook.draft.v1.${childId}`;
}

function restoreDraft(childId: string): StorybookCreateDraft {
  try {
    const json = window.sessionStorage.getItem(storageKey(childId));
    if (!json) return EMPTY_DRAFT;
    const saved: unknown = JSON.parse(json);
    if (!saved || typeof saved !== "object") return EMPTY_DRAFT;
    const fields = saved as Record<string, unknown>;
    return {
      protagonist: STORYBOOK_PROTAGONISTS.find((p) => p.id === fields.protagonist)?.id ?? "",
      setting: STORYBOOK_SETTINGS.find((s) => s.id === fields.setting)?.id ?? "",
      theme: STORYBOOK_THEMES.find((t) => t === fields.theme) ?? "",
      customIdea: typeof fields.customIdea === "string" ? fields.customIdea : "",
    };
  } catch {
    // An unavailable browser store or an old, unreadable draft still allows editing.
    return EMPTY_DRAFT;
  }
}

export function getStorybookDraft(childId: string): StorybookCreateDraft {
  const cached = drafts.get(childId);
  if (cached) return cached;
  const draft = restoreDraft(childId);
  drafts.set(childId, draft);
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
  drafts.set(childId, next);
  let persisted = true;
  try {
    if (hasStorybookDraft(next)) window.sessionStorage.setItem(storageKey(childId), JSON.stringify(next));
    else window.sessionStorage.removeItem(storageKey(childId));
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
