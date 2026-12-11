import type { ResumeCursor, RoleplayScenario, RoleplayTurnResponse } from "../types/api";
import type { TheaterReplayLine } from "../visualizers/theater/TheaterCurtainCall";
import type { TheaterExchangeEntry } from "../visualizers/theater/TheaterReplyDock";
import { apiClient } from "./apiClient";
import {
  mergeUniqueShowIds,
  readCursorNumber,
  readCursorString,
  readCursorStringArray,
} from "./resumeUi";
import { writeCompletedShows } from "./theaterStorage.ts";

export interface TheaterResumedTarget {
  scenario: RoleplayScenario;
  actNumber: number;
  collectedProps: string[];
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
  const actNumber = Math.max(1, Math.min(rawAct, Math.max(1, scenario.acts.length)));
  const collectedProps = readCursorStringArray(cursor, "collected_props").slice(0, 6);
  return { scenario, actNumber, collectedProps };
}

export function syncTheaterCompletedShows(
  userId: string,
  childId: string,
  localCompleted: string[],
  onMerged: (merged: string[], savedCursor?: ResumeCursor) => void,
): void {
  void apiClient
    .getChildResume(childId)
    .then((bundle) => {
      const merged = mergeUniqueShowIds(localCompleted, bundle.theater_completed_shows);
      writeCompletedShows(userId, childId, merged);
      const existing = bundle.by_studio.forest_theater;
      onMerged(merged, existing?.cursor);
      if (merged.length > bundle.theater_completed_shows.length) {
        apiClient.upsertChildResumeSafe(childId, "forest_theater", {
          titleZh: existing?.title_zh || "森林小剧场",
          subtitleZh: existing?.subtitle_zh || `已谢幕 ${merged.length} 部舞台剧`,
          cursor: { ...(existing?.cursor ?? {}), completed_show_ids: merged },
        });
      }
    })
    .catch(() => undefined);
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
): void {
  const totalActs = Math.max(1, params.scenario.acts.length);
  const subtitleZh =
    params.phase === "finale"
      ? `《${params.scenario.title_zh}》圆满谢幕`
      : `《${params.scenario.title_zh}》第 ${Math.min(params.actNumber, totalActs)}/${totalActs} 幕`;
  apiClient.upsertChildResumeSafe(childId, "forest_theater", {
    titleZh: "森林小剧场",
    subtitleZh,
    cursor: {
      scenario_id: params.scenario.id,
      scenario_title: params.scenario.title_zh,
      act_number: params.actNumber,
      total_acts: totalActs,
      phase: params.phase,
      collected_props: params.collectedProps.slice(0, 6),
      completed_show_ids: params.completedShowIds.slice(0, 24),
    },
  });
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
  return [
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
}
