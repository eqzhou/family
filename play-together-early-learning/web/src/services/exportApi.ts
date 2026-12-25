import { AuthRequiredError, getActiveParentPin, notifyAuthRequired } from "./httpCore.ts";

export interface HouseholdExportResult {
  blob: Blob;
  filename: string;
}

function defaultArchiveFilename(): string {
  const now = new Date();
  const yyyy = String(now.getUTCFullYear());
  const mm = String(now.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(now.getUTCDate()).padStart(2, "0");
  return `family-archive-${yyyy}${mm}${dd}.zip`;
}

export function parseContentDispositionFilename(
  headerValue: string | null,
  fallback = defaultArchiveFilename(),
): string {
  if (!headerValue) return fallback;
  const starMatch = /filename\*\s*=\s*UTF-8''([^;]+)/i.exec(headerValue);
  if (starMatch?.[1]) {
    try {
      const decoded = decodeURIComponent(starMatch[1].trim()).replace(/[/\\]/g, "_");
      if (decoded) return decoded;
    } catch {
      // Fall back to regular filename parsing below.
    }
  }
  const quotedMatch = /filename\s*=\s*"([^"]+)"/i.exec(headerValue);
  if (quotedMatch?.[1]) {
    const cleaned = quotedMatch[1].trim().replace(/[/\\]/g, "_");
    if (cleaned) return cleaned;
  }
  const bareMatch = /filename\s*=\s*([^;\s]+)/i.exec(headerValue);
  if (bareMatch?.[1]) {
    const cleaned = bareMatch[1].trim().replace(/^["']|["']$/g, "").replace(/[/\\]/g, "_");
    if (cleaned) return cleaned;
  }
  return fallback;
}

async function readErrorDetail(response: Response): Promise<string> {
  try {
    const body: unknown = await response.json();
    if (body && typeof body === "object" && "detail" in body) {
      const detail = (body as { detail?: unknown }).detail;
      if (typeof detail === "string" && detail.trim()) {
        return detail.trim();
      }
      if (detail && typeof detail === "object" && "message" in detail) {
        const message = (detail as { message?: unknown }).message;
        if (typeof message === "string" && message.trim()) {
          return message.trim();
        }
      }
    }
  } catch {
    // Non-JSON error body; fall through to friendly status message.
  }
  return "";
}

function mapExportErrorMessage(status: number, serverDetail: string): string {
  if (serverDetail) return serverDetail;
  if (status === 401) return "登录状态已失效，请重新登录后再导出家庭数据";
  if (status === 403) return "导出未通过权限校验，请先验证家长 PIN 或刷新页面重试";
  if (status === 423) return "家长门禁或学习锁当前处于锁定状态，请先解锁后再导出";
  if (status === 429) return "请求过于频繁，请稍后再试";
  if (status >= 500) return "服务器打包导出失败，请稍后重试";
  return `导出家庭数据失败（状态码 ${status}）`;
}

export async function exportHouseholdArchive(options?: {
  pin?: string;
}): Promise<HouseholdExportResult> {
  const headers = new Headers();
  headers.set("X-Requested-With", "fetch");
  const effectivePin = (options?.pin ?? getActiveParentPin()).trim();
  if (effectivePin) {
    headers.set("X-Parent-Pin", effectivePin);
  }

  const response = await fetch("/api/parent/export", {
    method: "POST",
    credentials: "same-origin",
    headers,
  });

  if (!response.ok) {
    const detail = await readErrorDetail(response);
    const message = mapExportErrorMessage(response.status, detail);
    if (response.status === 401) {
      notifyAuthRequired();
      throw new AuthRequiredError(message);
    }
    throw new Error(message);
  }

  const blob = await response.blob();
  const filename = parseContentDispositionFilename(response.headers.get("content-disposition"));
  return { blob, filename };
}

export const exportApi = {
  exportHouseholdArchive,
};
