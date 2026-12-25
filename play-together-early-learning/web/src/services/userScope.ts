/**
 * Single source of truth for the currently authenticated user id.
 * Browser storage keys for per-user data (storybook drafts, theater
 * completion flags) are namespaced with this id so switching accounts
 * on the same browser never reads or writes another user's data.
 */

import { clearPwaUserCaches } from "./pwaCache.ts";

let currentUserId = "";

const listeners = new Set<() => void>();

export function setCurrentUserId(userId: string): void {
  if (currentUserId === userId) return;
  const previousUserId = currentUserId;
  currentUserId = userId;
  if (previousUserId) {
    void clearPwaUserCaches();
  }
  listeners.forEach((fn) => fn());
}

export function getCurrentUserId(): string {
  return currentUserId;
}

export function subscribeCurrentUserId(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
