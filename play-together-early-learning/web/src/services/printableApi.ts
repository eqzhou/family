import type {
  CompletePrintableReq,
  CompletePrintableRes,
  PrintableSubject,
  PrintableWorksheetDTO,
} from "../types/api";
import { requestJson } from "./httpCore.ts";

export const printableApi = {
  getPrintableWorksheet(
    childId: string,
    options?: { seed?: number; subject?: PrintableSubject; difficulty?: 1 | 2; weakOnly?: boolean },
  ): Promise<PrintableWorksheetDTO> {
    const params = new URLSearchParams();
    if (typeof options?.seed === "number") params.set("seed", String(options.seed));
    if (options?.subject) params.set("subject", options.subject);
    if (typeof options?.difficulty === "number") params.set("difficulty", String(options.difficulty));
    if (options?.weakOnly) params.set("weak_only", "true");
    const query = params.toString();
    return requestJson<PrintableWorksheetDTO>(
      `/api/printable/${encodeURIComponent(childId)}${query ? `?${query}` : ""}`,
    );
  },

  completePrintableWorksheet(
    childId: string,
    payload: CompletePrintableReq,
  ): Promise<CompletePrintableRes> {
    return requestJson<CompletePrintableRes>(
      `/api/children/${encodeURIComponent(childId)}/printable/complete`,
      {
        method: "POST",
        body: JSON.stringify({
          seed: payload.seed,
          worksheet_date: payload.worksheetDate ?? "",
          skill_ids: payload.skillIds ?? [],
        }),
      },
    );
  },
};
