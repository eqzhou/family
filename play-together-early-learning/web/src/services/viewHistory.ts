import type { StudioChoice } from "../data/studioCatalog";
import type { ChildProfile, ResumeCursor } from "../types/api";

export type ActiveRoute =
  | { kind: "home" }
  | { kind: "hub"; child: ChildProfile }
  | { kind: "studio"; child: ChildProfile; studio: StudioChoice; initialCursor?: ResumeCursor }
  | { kind: "sticker_album"; child: ChildProfile }
  | { kind: "co_play" }
  | { kind: "parent" }
  | { kind: "printable"; childId: string; weakOnly?: boolean };

type RouteReference =
  | { kind: "home" | "parent" | "co_play" }
  | { kind: "hub" | "sticker_album"; childId: string }
  | { kind: "printable"; childId: string; weakOnly?: boolean }
  | { kind: "studio"; childId: string; studio: StudioChoice };

export interface ViewHistoryState {
  familyRoute: RouteReference;
  userId: string;
  depth: number;
}

export const STUDIO_CHOICES: readonly StudioChoice[] = [
  "math", "math_lab", "spatial_time", "toddler_play", "toddler_english",
  "phonics_lab", "forest_theater", "english", "vocab_wall", "storybook",
  "bedtime_nest", "drawing_book", "growth_album", "family_moments", "weekend_outing",
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function toViewHistoryState(route: ActiveRoute, userId: string, depth = 0): ViewHistoryState {
  let familyRoute: RouteReference;
  if (route.kind === "hub") familyRoute = { kind: "hub", childId: route.child.id };
  else if (route.kind === "sticker_album") familyRoute = { kind: "sticker_album", childId: route.child.id };
  else if (route.kind === "studio") familyRoute = { kind: "studio", childId: route.child.id, studio: route.studio };
  else familyRoute = route;
  return { familyRoute, userId, depth };
}

export function historyDepth(state: unknown, userId: string): number {
  if (!isRecord(state) || state.userId !== userId) return 0;
  return typeof state.depth === "number" && Number.isSafeInteger(state.depth) && state.depth >= 0 ? state.depth : 0;
}

/** History holds identifiers only. Resolve children from the authenticated bootstrap. */
export function parseViewHistoryRoute(state: unknown, userId: string, children: ChildProfile[]): ActiveRoute | null {
  if (!userId || !isRecord(state) || state.userId !== userId || !isRecord(state.familyRoute)) return null;
  const route = state.familyRoute;
  if (route.kind === "home" || route.kind === "parent" || route.kind === "co_play") return { kind: route.kind };
  const child = children.find((item) => item.id === route.childId);
  if (!child) return null;
  if (route.kind === "printable") {
    return { kind: "printable", childId: child.id, ...(route.weakOnly === true ? { weakOnly: true } : {}) };
  }
  if (route.kind === "hub") return { kind: "hub", child };
  if (route.kind === "sticker_album") return { kind: "sticker_album", child };
  if (route.kind === "studio" && typeof route.studio === "string" && STUDIO_CHOICES.includes(route.studio as StudioChoice)) {
    return { kind: "studio", child, studio: route.studio as StudioChoice };
  }
  return null;
}
