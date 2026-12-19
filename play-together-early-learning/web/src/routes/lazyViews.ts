import { lazy } from "react";

export const loadHubChunk = () => import("../views/ChildSubjectHub");
export const loadNumberSenseChunk = () => import("../views/NumberSenseLabView");
export const loadSpatialChunk = () => import("../views/SpatialTimeLabView");
export const loadToddlerChunk = () => import("../views/ToddlerPlaygroundView");
export const loadSisterChunk = () => import("../views/SisterExplorerView");
export const loadBrotherChunk = () => import("../views/BrotherDirectorView");
export const loadVocabChunk = () => import("../views/VocabWallView");
export const loadStorybookChunk = () => import("../views/StorybookStudioView");
export const loadBedtimeNestChunk = () => import("../views/BedtimeNestView");
export const loadDrawingChunk = () => import("../views/MagicDrawingBookView");
export const loadPhonicsChunk = () => import("../views/PhonicsLabView");
export const loadTheaterChunk = () => import("../views/ForestTheaterView");
export const loadToddlerEnglishChunk = () => import("../views/ToddlerEnglishView");
export const loadGrowthAlbumChunk = () => import("../views/GrowthAlbumView");
export const loadFamilyMomentsChunk = () => import("../views/FamilyMomentsView");
export const loadWeekendOutingChunk = () => import("../views/WeekendOutingView");
export const loadParentChunk = () => import("../views/ParentConsoleView");
export const loadPrintableChunk = () => import("../views/PrintableWorksheet");
export const loadStickerAlbumChunk = () => import("../views/StickerAlbumView");
export const loadSiblingCoPlayChunk = () => import("../views/SiblingCoPlayView");

export const ChildSubjectHub = lazy(() =>
  loadHubChunk().then((m) => ({ default: m.ChildSubjectHub })),
);
export const NumberSenseLabView = lazy(() =>
  loadNumberSenseChunk().then((m) => ({ default: m.NumberSenseLabView })),
);
export const SpatialTimeLabView = lazy(() =>
  loadSpatialChunk().then((m) => ({ default: m.SpatialTimeLabView })),
);
export const ToddlerPlaygroundView = lazy(() =>
  loadToddlerChunk().then((m) => ({ default: m.ToddlerPlaygroundView })),
);
export const SisterExplorerView = lazy(() =>
  loadSisterChunk().then((m) => ({ default: m.SisterExplorerView })),
);
export const BrotherDirectorView = lazy(() =>
  loadBrotherChunk().then((m) => ({ default: m.BrotherDirectorView })),
);
export const VocabWallView = lazy(() =>
  loadVocabChunk().then((m) => ({ default: m.VocabWallView })),
);
export const StorybookStudioView = lazy(() =>
  loadStorybookChunk().then((m) => ({ default: m.StorybookStudioView })),
);
export const BedtimeNestView = lazy(() =>
  loadBedtimeNestChunk().then((m) => ({ default: m.BedtimeNestView })),
);
export const MagicDrawingBookView = lazy(() =>
  loadDrawingChunk().then((m) => ({ default: m.MagicDrawingBookView })),
);
export const PhonicsLabView = lazy(() =>
  loadPhonicsChunk().then((m) => ({ default: m.PhonicsLabView })),
);
export const ForestTheaterView = lazy(() =>
  loadTheaterChunk().then((m) => ({ default: m.ForestTheaterView })),
);
export const ToddlerEnglishView = lazy(() =>
  loadToddlerEnglishChunk().then((m) => ({ default: m.ToddlerEnglishView })),
);
export const GrowthAlbumView = lazy(() =>
  loadGrowthAlbumChunk().then((m) => ({ default: m.GrowthAlbumView })),
);
export const FamilyMomentsView = lazy(() =>
  loadFamilyMomentsChunk().then((m) => ({ default: m.FamilyMomentsView })),
);
export const WeekendOutingView = lazy(() =>
  loadWeekendOutingChunk().then((m) => ({ default: m.WeekendOutingView })),
);
export const ParentConsoleView = lazy(() =>
  loadParentChunk().then((m) => ({ default: m.ParentConsoleView })),
);
export const PrintableWorksheetView = lazy(() =>
  loadPrintableChunk().then((m) => ({ default: m.PrintableWorksheetView })),
);
export const StickerAlbumView = lazy(() =>
  loadStickerAlbumChunk().then((m) => ({ default: m.StickerAlbumView })),
);
export const SiblingCoPlayView = lazy(() =>
  loadSiblingCoPlayChunk().then((m) => ({ default: m.SiblingCoPlayView })),
);

export function prefetchHubAndTopStudios(inHub: boolean): void {
  void loadHubChunk().catch(() => undefined);
  if (inHub) {
    void loadNumberSenseChunk().catch(() => undefined);
    void loadPhonicsChunk().catch(() => undefined);
    void loadToddlerChunk().catch(() => undefined);
    void loadToddlerEnglishChunk().catch(() => undefined);
  }
}
