import type { ReactElement } from "react";
import type { StudioChoice } from "../data/studioCatalog";
import { updateStorybookDraft } from "../services/storybookDraft";
import type { ChildProfile, ChildStarSummary, HeartbeatSource, ResumeCursor } from "../types/api";
import {
  BedtimeNestView,
  BrotherDirectorView,
  FamilyMomentsView,
  ForestTheaterView,
  GrowthAlbumView,
  MagicDrawingBookView,
  NumberSenseLabView,
  PhonicsLabView,
  SisterExplorerView,
  SpatialTimeLabView,
  StorybookStudioView,
  ToddlerEnglishView,
  ToddlerPlaygroundView,
  VocabWallView,
  WeekendOutingView,
} from "./lazyViews";

export interface StudioRenderContext {
  child: ChildProfile;
  siblings?: ChildProfile[];
  initialCursor?: ResumeCursor;
  starSummary?: ChildStarSummary | null;
  onBack: () => void;
  onSelectStudio: (studio: StudioChoice, cursor?: ResumeCursor) => void;
  onSelectChildStudio?: (
    targetChild: ChildProfile,
    studio: StudioChoice,
    cursor?: ResumeCursor,
  ) => void;
}

interface StudioRegistration {
  heartbeatSource: HeartbeatSource;
  exemptTimeLock?: boolean;
  render: (ctx: StudioRenderContext) => ReactElement;
}

const STUDIO_REGISTRY: Record<StudioChoice, StudioRegistration> = {
  math_lab: {
    heartbeatSource: "math_lab",
    render: ({ child, initialCursor, starSummary, onBack }) => (
      <NumberSenseLabView
        child={child}
        initialCursor={initialCursor}
        starSummary={starSummary}
        onBack={onBack}
      />
    ),
  },
  spatial_time: {
    heartbeatSource: "general",
    render: ({ child, initialCursor, starSummary, onBack }) => (
      <SpatialTimeLabView
        child={child}
        initialCursor={initialCursor}
        starSummary={starSummary}
        onBack={onBack}
      />
    ),
  },
  toddler_play: {
    heartbeatSource: "general",
    render: ({ child, initialCursor, starSummary, onBack }) => (
      <ToddlerPlaygroundView
        child={child}
        initialCursor={initialCursor}
        starSummary={starSummary}
        onBack={onBack}
      />
    ),
  },
  toddler_english: {
    heartbeatSource: "general",
    render: ({ child, initialCursor, starSummary, onBack }) => (
      <ToddlerEnglishView
        child={child}
        initialCursor={initialCursor}
        starSummary={starSummary}
        onBack={onBack}
      />
    ),
  },
  phonics_lab: {
    heartbeatSource: "general",
    render: ({ child, initialCursor, starSummary, onBack }) => (
      <PhonicsLabView
        child={child}
        initialCursor={initialCursor}
        starSummary={starSummary}
        onBack={onBack}
      />
    ),
  },
  forest_theater: {
    heartbeatSource: "roleplay",
    render: ({ child, initialCursor, starSummary, onBack }) => (
      <ForestTheaterView
        child={child}
        initialCursor={initialCursor}
        starSummary={starSummary}
        onBack={onBack}
      />
    ),
  },
  vocab_wall: {
    heartbeatSource: "vocab",
    render: ({ child, initialCursor, starSummary, onBack, onSelectStudio }) => (
      <VocabWallView
        child={child}
        initialCursor={initialCursor}
        starSummary={starSummary}
        onBack={onBack}
        onStartEnglishQuiz={() => onSelectStudio("english")}
      />
    ),
  },
  storybook: {
    heartbeatSource: "storybook",
    render: ({ child, initialCursor, starSummary, onBack, onSelectStudio }) => (
      <StorybookStudioView
        key={child.id}
        child={child}
        initialCursor={initialCursor}
        starSummary={starSummary}
        onBack={onBack}
        onOpenBedtime={(bookId) => onSelectStudio("bedtime_nest", { book_id: bookId, page_idx: 0 })}
      />
    ),
  },
  bedtime_nest: {
    heartbeatSource: "storybook",
    exemptTimeLock: true,
    render: ({ child, initialCursor, starSummary, onBack }) => (
      <BedtimeNestView
        key={child.id}
        child={child}
        initialCursor={initialCursor}
        starSummary={starSummary}
        onBack={onBack}
      />
    ),
  },
  drawing_book: {
    heartbeatSource: "canvas",
    render: ({ child, initialCursor, starSummary, onBack, onSelectStudio }) => (
      <MagicDrawingBookView
        child={child}
        initialCursor={initialCursor}
        starSummary={starSummary}
        onBack={onBack}
        onCreateStorybook={(idea) => {
          updateStorybookDraft(child.id, { customIdea: idea });
          onSelectStudio("storybook", { tab: "create" });
        }}
      />
    ),
  },
  growth_album: {
    heartbeatSource: "general",
    exemptTimeLock: true,
    render: ({ child, initialCursor, starSummary, onBack, onSelectStudio }) => (
      <GrowthAlbumView
        child={child}
        initialCursor={initialCursor}
        starSummary={starSummary}
        onBack={onBack}
        onOpenStorybook={(bookId, isBedtime) =>
          onSelectStudio(isBedtime ? "bedtime_nest" : "storybook", {
            book_id: bookId,
            page_idx: 0,
          })
        }
      />
    ),
  },
  family_moments: {
    heartbeatSource: "general",
    exemptTimeLock: true,
    render: ({ child, siblings, initialCursor, starSummary, onBack }) => (
      <FamilyMomentsView
        child={child}
        siblings={siblings}
        initialCursor={initialCursor}
        starSummary={starSummary}
        onBack={onBack}
      />
    ),
  },
  weekend_outing: {
    heartbeatSource: "general",
    exemptTimeLock: true,
    render: ({
      child,
      siblings,
      initialCursor,
      onBack,
      onSelectStudio,
      onSelectChildStudio,
    }) => (
      <WeekendOutingView
        child={child}
        siblings={siblings}
        initialCursor={initialCursor}
        onBack={onBack}
        onOpenBedtimeMemory={(seedText, targetChildId) => {
          const targetChild =
            (targetChildId && siblings?.find((c) => c.id === targetChildId)) || child;
          const cursor: ResumeCursor = seedText ? { day_memory: seedText } : {};
          if (onSelectChildStudio) {
            onSelectChildStudio(targetChild, "bedtime_nest", cursor);
          } else {
            onSelectStudio("bedtime_nest", cursor);
          }
        }}
      />
    ),
  },
  math: {
    heartbeatSource: "general",
    render: ({ child, starSummary, onBack, onSelectStudio }) =>
      child.mode === "director" ? (
        <BrotherDirectorView
          child={child}
          track="math"
          starSummary={starSummary}
          onExit={onBack}
        />
      ) : (
        <SisterExplorerView
          child={child}
          track="math"
          starSummary={starSummary}
          onExit={onBack}
          onOpenDrawingBook={() => onSelectStudio("drawing_book")}
        />
      ),
  },
  english: {
    heartbeatSource: "general",
    render: ({ child, starSummary, onBack, onSelectStudio }) =>
      child.mode === "director" ? (
        <BrotherDirectorView
          child={child}
          track="english"
          starSummary={starSummary}
          onExit={onBack}
        />
      ) : (
        <SisterExplorerView
          child={child}
          track="english"
          starSummary={starSummary}
          onExit={onBack}
          onOpenDrawingBook={() => onSelectStudio("drawing_book")}
        />
      ),
  },
};

export function getStudioHeartbeatSource(studio: StudioChoice): HeartbeatSource {
  return STUDIO_REGISTRY[studio].heartbeatSource;
}

export function isStudioTimeLockExempt(studio: StudioChoice): boolean {
  return Boolean(STUDIO_REGISTRY[studio].exemptTimeLock);
}

export function renderStudioView(studio: StudioChoice, ctx: StudioRenderContext): ReactElement {
  return STUDIO_REGISTRY[studio].render(ctx);
}
