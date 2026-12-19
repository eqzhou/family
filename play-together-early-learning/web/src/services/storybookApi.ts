import type { IllustratedStorybook } from "../types/api";
import { requestJson } from "./httpCore.ts";

export interface StorybookPagePatchInput {
  page_number: number;
  english_text?: string;
  chinese_caption?: string;
  highlight_words?: string[];
  parent_prompt_zh?: string;
  scene_illustration_en?: string;
}

export interface NewStorybookPageInput {
  english_text: string;
  chinese_caption: string;
  highlight_words?: string[];
  parent_prompt_zh?: string;
  scene_illustration_en?: string;
}

export interface StorybookPatchPayload {
  title_zh?: string;
  title_en?: string;
  is_favorite?: boolean;
  is_read?: boolean;
  pages?: StorybookPagePatchInput[];
  page_order?: number[];
  delete_page_numbers?: number[];
  add_page?: NewStorybookPageInput;
}

export const storybookApi = {
  patchStorybook(bookId: string, patch: StorybookPatchPayload): Promise<IllustratedStorybook> {
    return requestJson<IllustratedStorybook>(`/api/storybooks/${encodeURIComponent(bookId)}`, {
      method: "PATCH",
      body: JSON.stringify(patch),
    });
  },

  createStorybookSequel(
    bookId: string,
    payload?: { customIdea?: string; waitForImages?: boolean },
  ): Promise<IllustratedStorybook> {
    return requestJson<IllustratedStorybook>(
      `/api/storybooks/${encodeURIComponent(bookId)}/sequel`,
      {
        method: "POST",
        body: JSON.stringify({
          custom_idea: payload?.customIdea?.trim() ?? "",
          wait_for_images: payload?.waitForImages ?? false,
        }),
      },
    );
  },
};
