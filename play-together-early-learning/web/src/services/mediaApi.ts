import { notifyAuthRequired, notifyRateLimit, requestJson } from "./httpCore.ts";

export type FamilyMediaKind = "photo" | "audio" | "sketch";

export interface UploadedMediaDTO {
  id: string;
  url: string;
  mime_type: string;
  byte_size: number;
  kind: FamilyMediaKind;
  caption_zh?: string;
}

export async function uploadMediaFile(
  childId: string,
  kind: FamilyMediaKind,
  file: Blob | File,
  captionZh = "",
  filename?: string,
): Promise<UploadedMediaDTO> {
  const form = new FormData();
  form.append("child_id", childId);
  form.append("kind", kind);
  if (captionZh.trim()) form.append("caption_zh", captionZh.trim().slice(0, 120));
  const fallbackName =
    file instanceof File
      ? file.name
      : kind === "audio"
        ? `recording.${file.type.includes("mp4") ? "mp4" : file.type.includes("ogg") ? "ogg" : file.type.includes("wav") ? "wav" : "webm"}`
        : `upload.${file.type.includes("jpeg") ? "jpg" : file.type.includes("webp") ? "webp" : "png"}`;
  form.append("file", file, filename || fallbackName);

  const response = await fetch("/api/media/upload", {
    method: "POST",
    credentials: "same-origin",
    headers: { "X-Requested-With": "fetch" },
    body: form,
  });

  if (response.status === 401) {
    notifyAuthRequired();
    throw new Error("请先登录账号");
  }
  if (response.status === 429) {
    let detail = "请求过于频繁，请稍后再试";
    try {
      const errBody = (await response.json()) as { detail?: unknown };
      if (typeof errBody.detail === "string" && errBody.detail) detail = errBody.detail;
    } catch {
      // Non-JSON 429 response; keep default message.
    }
    notifyRateLimit(detail);
    throw new Error(detail);
  }
  if (!response.ok) {
    let detail = `文件上传失败 (${response.status})`;
    try {
      const errBody = (await response.json()) as { detail?: unknown };
      if (typeof errBody.detail === "string" && errBody.detail) detail = errBody.detail;
    } catch {
      // Ignore non-JSON error body.
    }
    throw new Error(detail);
  }
  return (await response.json()) as UploadedMediaDTO;
}

export function deleteMediaFile(mediaId: string): Promise<{ deleted: boolean }> {
  return requestJson<{ deleted: boolean }>(`/api/media/${encodeURIComponent(mediaId)}`, {
    method: "DELETE",
  });
}
