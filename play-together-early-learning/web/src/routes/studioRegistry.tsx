import type { ReactElement } from "react";
import type { StudioChoice } from "../data/studioCatalog";
import type { ChildProfile, HeartbeatSource } from "../types/api";
import {
  BedtimeNestView,
  BrotherDirectorView,
  ForestTheaterView,
  MagicDrawingBookView,
  NumberSenseLabView,
  PhonicsLabView,
  SisterExplorerView,
  SpatialTimeLabView,
  StorybookStudioView,
  ToddlerEnglishView,
  ToddlerPlaygroundView,
  VocabWallView,
} from "./lazyViews";

export interface StudioRenderContext {
  child: ChildProfile;
  onBack: () => void;
  onSelectStudio: (studio: StudioChoice) => void;
}

interface StudioRegistration {
  heartbeatSource: HeartbeatSource;
  render: (ctx: StudioRenderContext) => ReactElement;
}

const STUDIO_REGISTRY: Record<StudioChoice, StudioRegistration> = {
  math_lab: {
    heartbeatSource: "math_lab",
    render: ({ child, onBack }) => <NumberSenseLabView child={child} onBack={onBack} />,
  },
  spatial_time: {
    heartbeatSource: "general",
    render: ({ child, onBack }) => <SpatialTimeLabView child={child} onBack={onBack} />,
  },
  toddler_play: {
    heartbeatSource: "general",
    render: ({ child, onBack }) => <ToddlerPlaygroundView child={child} onBack={onBack} />,
  },
  toddler_english: {
    heartbeatSource: "general",
    render: ({ child, onBack }) => <ToddlerEnglishView child={child} onBack={onBack} />,
  },
  phonics_lab: {
    heartbeatSource: "general",
    render: ({ child, onBack }) => <PhonicsLabView child={child} onBack={onBack} />,
  },
  forest_theater: {
    heartbeatSource: "roleplay",
    render: ({ child, onBack }) => <ForestTheaterView child={child} onBack={onBack} />,
  },
  vocab_wall: {
    heartbeatSource: "vocab",
    render: ({ child, onBack, onSelectStudio }) => (
      <VocabWallView
        child={child}
        onBack={onBack}
        onStartEnglishQuiz={() => onSelectStudio("english")}
      />
    ),
  },
  storybook: {
    heartbeatSource: "storybook",
    render: ({ child, onBack }) => (
      <StorybookStudioView key={child.id} child={child} onBack={onBack} />
    ),
  },
  bedtime_nest: {
    heartbeatSource: "storybook",
    render: ({ child, onBack }) => <BedtimeNestView key={child.id} child={child} onBack={onBack} />,
  },
  drawing_book: {
    heartbeatSource: "canvas",
    render: ({ child, onBack }) => <MagicDrawingBookView child={child} onBack={onBack} />,
  },
  math: {
    heartbeatSource: "general",
    render: ({ child, onBack, onSelectStudio }) =>
      child.mode === "director" ? (
        <BrotherDirectorView child={child} track="math" onExit={onBack} />
      ) : (
        <SisterExplorerView
          child={child}
          track="math"
          onExit={onBack}
          onOpenDrawingBook={() => onSelectStudio("drawing_book")}
        />
      ),
  },
  english: {
    heartbeatSource: "general",
    render: ({ child, onBack, onSelectStudio }) =>
      child.mode === "director" ? (
        <BrotherDirectorView child={child} track="english" onExit={onBack} />
      ) : (
        <SisterExplorerView
          child={child}
          track="english"
          onExit={onBack}
          onOpenDrawingBook={() => onSelectStudio("drawing_book")}
        />
      ),
  },
};

export function getStudioHeartbeatSource(studio: StudioChoice): HeartbeatSource {
  return STUDIO_REGISTRY[studio].heartbeatSource;
}

export function renderStudioView(studio: StudioChoice, ctx: StudioRenderContext): ReactElement {
  return STUDIO_REGISTRY[studio].render(ctx);
}
