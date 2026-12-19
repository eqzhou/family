import type {
  CompleteOutingPlanReq,
  CreateOutingPlaceReq,
  CreateOutingPlanReq,
  CreatePackingTemplateReq,
  GenerateOutingPlanReq,
  OutingPackingTemplate,
  OutingPlace,
  OutingPlaceFilters,
  OutingPlan,
  OutingPlanCompleteResult,
  OutingStatus,
  UpdateOutingPlaceReq,
  UpdateOutingPlanReq,
  UpdatePackingTemplateReq,
} from "../types/outing.ts";
import { requestJson } from "./httpCore.ts";

export const outingApi = {
  listOutingPlaces(filters?: OutingPlaceFilters): Promise<OutingPlace[]> {
    const params = new URLSearchParams();
    if (filters?.setting_type) params.set("setting_type", filters.setting_type);
    if (filters?.rain_friendly !== undefined) {
      params.set("rain_friendly", String(filters.rain_friendly));
    }
    if (filters?.max_drive !== undefined) params.set("max_drive", String(filters.max_drive));
    if (filters?.stroller_friendly !== undefined) {
      params.set("stroller_friendly", String(filters.stroller_friendly));
    }
    if (filters?.q?.trim()) params.set("q", filters.q.trim());
    const qs = params.toString();
    return requestJson<OutingPlace[]>(`/api/weekend-outing/places${qs ? `?${qs}` : ""}`);
  },

  createOutingPlace(req: CreateOutingPlaceReq): Promise<OutingPlace> {
    return requestJson<OutingPlace>("/api/weekend-outing/places", {
      method: "POST",
      body: JSON.stringify(req),
    });
  },

  updateOutingPlace(placeId: string, req: UpdateOutingPlaceReq): Promise<OutingPlace> {
    return requestJson<OutingPlace>(
      `/api/weekend-outing/places/${encodeURIComponent(placeId)}`,
      { method: "PATCH", body: JSON.stringify(req) },
    );
  },

  deleteOutingPlace(placeId: string): Promise<{ deleted: boolean }> {
    return requestJson<{ deleted: boolean }>(
      `/api/weekend-outing/places/${encodeURIComponent(placeId)}`,
      { method: "DELETE" },
    );
  },

  listOutingPackingTemplates(): Promise<OutingPackingTemplate[]> {
    return requestJson<OutingPackingTemplate[]>("/api/weekend-outing/packing-templates");
  },

  createOutingPackingTemplate(req: CreatePackingTemplateReq): Promise<OutingPackingTemplate> {
    return requestJson<OutingPackingTemplate>("/api/weekend-outing/packing-templates", {
      method: "POST",
      body: JSON.stringify(req),
    });
  },

  updateOutingPackingTemplate(
    templateId: string,
    req: UpdatePackingTemplateReq,
  ): Promise<OutingPackingTemplate> {
    return requestJson<OutingPackingTemplate>(
      `/api/weekend-outing/packing-templates/${encodeURIComponent(templateId)}`,
      { method: "PATCH", body: JSON.stringify(req) },
    );
  },

  deleteOutingPackingTemplate(templateId: string): Promise<{ deleted: boolean }> {
    return requestJson<{ deleted: boolean }>(
      `/api/weekend-outing/packing-templates/${encodeURIComponent(templateId)}`,
      { method: "DELETE" },
    );
  },

  listOutingPlans(status?: OutingStatus): Promise<OutingPlan[]> {
    const qs = status ? `?status=${encodeURIComponent(status)}` : "";
    return requestJson<OutingPlan[]>(`/api/weekend-outing/plans${qs}`);
  },

  createOutingPlan(req: CreateOutingPlanReq): Promise<OutingPlan> {
    return requestJson<OutingPlan>("/api/weekend-outing/plans", {
      method: "POST",
      body: JSON.stringify(req),
    });
  },

  generateOutingPlan(req: GenerateOutingPlanReq): Promise<OutingPlan> {
    return requestJson<OutingPlan>("/api/weekend-outing/plans/generate", {
      method: "POST",
      body: JSON.stringify(req),
    });
  },

  updateOutingPlan(planId: string, req: UpdateOutingPlanReq): Promise<OutingPlan> {
    return requestJson<OutingPlan>(
      `/api/weekend-outing/plans/${encodeURIComponent(planId)}`,
      { method: "PATCH", body: JSON.stringify(req) },
    );
  },

  deleteOutingPlan(planId: string): Promise<{ deleted: boolean }> {
    return requestJson<{ deleted: boolean }>(
      `/api/weekend-outing/plans/${encodeURIComponent(planId)}`,
      { method: "DELETE" },
    );
  },

  completeOutingPlan(
    planId: string,
    req: CompleteOutingPlanReq,
  ): Promise<OutingPlanCompleteResult> {
    return requestJson<OutingPlanCompleteResult>(
      `/api/weekend-outing/plans/${encodeURIComponent(planId)}/complete`,
      { method: "POST", body: JSON.stringify(req) },
    );
  },
};
