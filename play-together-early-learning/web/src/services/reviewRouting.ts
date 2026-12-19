import type { StudioChoice } from "../data/studioCatalog";
import type { ResumeCursor, ReviewItem } from "../types/api";
import { STUDIO_CHOICES } from "./viewHistory.ts";

export interface ReviewTargetRoute {
  studio: StudioChoice;
  cursor?: ResumeCursor;
}

export function resolveReviewItemRoute(
  item: ReviewItem | undefined,
  fallbackStudio: StudioChoice,
): ReviewTargetRoute {
  if (!item || !item.target_studio) {
    return { studio: fallbackStudio };
  }
  const candidate = item.target_studio as StudioChoice;
  if (!STUDIO_CHOICES.includes(candidate)) {
    return { studio: fallbackStudio };
  }
  if (item.target_tab && item.target_tab.trim()) {
    return { studio: candidate, cursor: { tab: item.target_tab.trim() } };
  }
  return { studio: candidate };
}
