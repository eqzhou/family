import type { ResumeCursor, RoleplayScenario, RoleplayTurnResponse } from "../types/api";
import type { TheaterReplayLine } from "../visualizers/theater/TheaterCurtainCall";
import type { TheaterExchangeEntry } from "../visualizers/theater/TheaterReplyDock";
import { apiClient } from "./apiClient.ts";
import {
  mergeUniqueShowIds,
  readCursorNumber,
  readCursorString,
  readCursorStringArray,
} from "./resumeUi.ts";
import { writeCompletedShows } from "./theaterStorage.ts";

export interface TheaterResumedTarget {
  scenario: RoleplayScenario;
  actNumber: number;
  collectedProps: string[];
}

export interface TheaterTurnResolution {
  isFinale: boolean;
  nextActNumber: number;
  stageClosing: boolean;
  promptOverride: string;
  persistActNumber: number;
  persistPhase: "stage" | "finale";
}

export function buildRecentTheaterHistory(
  history: TheaterExchangeEntry[],
): Array<{ role: "host" | "child"; text: string }> {
  return history.slice(-3).flatMap((entry) => [
    { role: "child" as const, text: entry.childText },
    { role: "host" as const, text: entry.aiReply.reply_en },
  ]);
}

export function buildTheaterReplaySegments(
  lines: TheaterReplayLine[],
): Array<{ text: string; lang: "en-US"; voice?: string; style?: string }> {
  return lines.map((line) => ({
    text: line.textEn,
    lang: "en-US" as const,
    voice: line.voice,
    style: line.style,
  }));
}

export function resolveTheaterTurnOutcome(
  targetScene: RoleplayScenario,
  currentActNumber: number,
  encoreMode: boolean,
  reply: Pick<RoleplayTurnResponse, "show_completed" | "next_act_number" | "next_prompt_en">,
): TheaterTurnResolution {
  const isFinale = !encoreMode && Boolean(reply.show_completed);
  if (isFinale) {
    return {
      isFinale: true,
      nextActNumber: targetScene.acts.length,
      stageClosing: true,
      promptOverride: reply.next_prompt_en || targetScene.finale_line_en,
      persistActNumber: targetScene.acts.length,
      persistPhase: "finale",
    };
  }
  const nextActNumber =
    !encoreMode && reply.next_act_number && reply.next_act_number <= targetScene.acts.length
      ? reply.next_act_number
      : currentActNumber;
  return {
    isFinale: false,
    nextActNumber,
    stageClosing: false,
    promptOverride: "",
    persistActNumber: nextActNumber,
    persistPhase: "stage",
  };
}

export function extractResumedTheaterTarget(
  scenarios: RoleplayScenario[],
  cursor?: ResumeCursor,
): TheaterResumedTarget | null {
  if (!cursor) return null;
  const phase = readCursorString(cursor, "phase");
  if (phase && phase !== "stage") return null;
  const scenarioId = readCursorString(cursor, "scenario_id");
  if (!scenarioId) return null;
  const scenario = scenarios.find((s) => s.id === scenarioId);
  if (!scenario) return null;
  const rawAct = readCursorNumber(cursor, "act_number") ?? 1;
  const actNumber = Math.max(1, Math.min(Math.floor(rawAct), Math.max(1, scenario.acts.length)));
  const collectedProps = readCursorStringArray(cursor, "collected_props").slice(0, 6);
  return { scenario, actNumber, collectedProps };
}

export function syncTheaterCompletedShows(
  userId: string,
  childId: string,
  localCompleted: string[],
  onMerged: (merged: string[], savedCursor?: ResumeCursor) => boolean,
): void {
  void apiClient
    .getChildResume(childId)
    .then((bundle) => {
      const merged = mergeUniqueShowIds(localCompleted, bundle.theater_completed_shows);
      const existing = bundle.by_studio.forest_theater;
      if (!onMerged(merged, existing?.cursor)) return;
      writeCompletedShows(userId, childId, merged);
      if (merged.length > bundle.theater_completed_shows.length) {
        apiClient.upsertChildResumeSafe(childId, "forest_theater", {
          titleZh: existing?.title_zh || "森林小剧场",
          subtitleZh: existing?.subtitle_zh || `已谢幕 ${merged.length} 部舞台剧`,
          cursor: { ...(existing?.cursor ?? {}), completed_show_ids: merged },
        });
      }
    })
    .catch(() => console.warn("剧场进度暂未同步，保留本机记录。"));
}

export function persistTheaterProgress(
  childId: string,
  params: {
    scenario: RoleplayScenario;
    actNumber: number;
    phase: "stage" | "finale";
    collectedProps: string[];
    completedShowIds: string[];
  },
): ResumeCursor {
  const totalActs = Math.max(1, params.scenario.acts.length);
  const subtitleZh =
    params.phase === "finale"
      ? `《${params.scenario.title_zh}》圆满谢幕`
      : `《${params.scenario.title_zh}》第 ${Math.min(params.actNumber, totalActs)}/${totalActs} 幕`;
  const cursor = {
    scenario_id: params.scenario.id,
    scenario_title: params.scenario.title_zh,
    act_number: params.actNumber,
    total_acts: totalActs,
    phase: params.phase,
    collected_props: params.collectedProps.slice(0, 6),
    completed_show_ids: params.completedShowIds.slice(0, 24),
  };
  apiClient.upsertChildResumeSafe(childId, "forest_theater", {
    titleZh: "森林小剧场",
    subtitleZh,
    cursor,
  });
  return cursor;
}

export function buildTheaterSpokenTurns(
  targetScene: RoleplayScenario,
  reply: RoleplayTurnResponse,
  isFinale: boolean,
): Array<{ text: string; lang: "en-US"; voice?: string; style?: string }> {
  const stageStyle = targetScene.tts_style || "theater_lively";
  const turns: Array<{ text: string; lang: "en-US"; voice?: string; style?: string }> = [
    { text: reply.reply_en, lang: "en-US", voice: targetScene.host_voice, style: stageStyle },
  ];
  if (reply.co_star_line_en) {
    turns.push({
      text: reply.co_star_line_en,
      lang: "en-US",
      voice: targetScene.co_star_voice || "marin",
      style: stageStyle,
    });
  }
  const closingText = isFinale ? targetScene.finale_line_en : reply.next_prompt_en;
  if (closingText) {
    turns.push({ text: closingText, lang: "en-US", voice: targetScene.host_voice, style: stageStyle });
  }
  return turns;
}

export function buildTheaterReplayLines(
  activeScene: RoleplayScenario | null,
  history: TheaterExchangeEntry[],
  childName: string,
): TheaterReplayLine[] {
  if (!activeScene) return [];
  const lines: TheaterReplayLine[] = [
    {
      speakerZh: activeScene.host_name_zh,
      textEn: activeScene.acts[0]?.prompt_en || activeScene.opening_line_en,
      voice: activeScene.host_voice,
      style: activeScene.tts_style,
    },
    ...history.flatMap((h) => {
      const items: TheaterReplayLine[] = [
        {
          speakerZh: childName,
          textEn: h.aiReply.recast_sentence_en,
          voice: "coral",
          style: "kid_cheerful",
          audioBlobUrl: h.childAudioUrl,
        },
        {
          speakerZh: activeScene.host_name_zh,
          textEn: h.aiReply.reply_en,
          voice: activeScene.host_voice,
          style: activeScene.tts_style,
        },
      ];
      if (h.aiReply.co_star_line_en && activeScene.co_star_name_zh) {
        items.push({
          speakerZh: activeScene.co_star_name_zh,
          textEn: h.aiReply.co_star_line_en,
          voice: activeScene.co_star_voice || "marin",
          style: activeScene.tts_style,
        });
      }
      return items;
    }),
  ];
  const closing = activeScene.finale_line_en?.trim();
  const lastLine = lines[lines.length - 1]?.textEn?.trim();
  if (history.length > 0 && closing && closing !== lastLine) {
    lines.push({
      speakerZh: activeScene.host_name_zh,
      textEn: closing,
      voice: activeScene.host_voice,
      style: activeScene.tts_style,
    });
  }
  return lines;
}
