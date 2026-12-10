import { getCurrentUserId } from "./userScope.ts";

export function readCompletedShows(userId: string, childId: string): string[] {
  try {
    const raw = window.localStorage.getItem(`family_theater_completed_${userId}_${childId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function writeCompletedShows(userId: string, childId: string, ids: string[]): void {
  try {
    window.localStorage.setItem(
      `family_theater_completed_${userId}_${childId}`,
      JSON.stringify(ids),
    );
  } catch {
    // Ignore storage quota / private mode failures
  }
}

/**
 * Clears theater completion storage for one child (or all children of the
 * current user). Used on logout so a different account sees a clean slate.
 */
export function clearForestTheaterCompleted(childId?: string): void {
  const userId = getCurrentUserId();
  if (childId !== undefined) {
    try {
      window.localStorage.removeItem(`family_theater_completed_${userId}_${childId}`);
    } catch {
      // Ignore storage access failures.
    }
    return;
  }
  try {
    const prefix = `family_theater_completed_${userId}_`;
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (key !== null && key.startsWith(prefix)) {
        keysToRemove.push(key);
      }
    }
    for (const key of keysToRemove) {
      window.localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage access failures.
  }
}
