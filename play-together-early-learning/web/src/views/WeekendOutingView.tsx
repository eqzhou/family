import { ArrowLeft, CalendarRange, MapPin, Package, Plus } from "lucide-react";
import { type ReactElement, useCallback, useEffect, useRef, useState } from "react";
import { apiClient } from "../services/apiClient";
import { playSuccessChime, playTapPop } from "../speech/soundEffects";
import type { ChildProfile, ResumeCursor } from "../types/api";
import type {
  CompleteOutingPlanReq,
  CreateOutingPlaceReq,
  CreateOutingPlanReq,
  CreatePackingTemplateReq,
  GenerateOutingPlanReq,
  OutingPackingTemplate,
  OutingPlace,
  OutingPlan,
  OutingPlanCompleteResult,
  UpdateOutingPlanReq,
  UpdatePackingTemplateReq,
} from "../types/outing";
import { InlineRetryCard } from "../visualizers/InlineRetryCard";
import { OutingBingoPrint } from "../visualizers/outing/OutingBingoPrint";
import { OutingPackingPanel } from "../visualizers/outing/OutingPackingPanel";
import { OutingPlaceCard } from "../visualizers/outing/OutingPlaceCard";
import { OutingPlaceForm } from "../visualizers/outing/OutingPlaceForm";
import { OutingPlanBuilder } from "../visualizers/outing/OutingPlanBuilder";
import { OutingPlanCard } from "../visualizers/outing/OutingPlanCard";
import { OutingRecapModal } from "../visualizers/outing/OutingRecapModal";

interface Props {
  child: ChildProfile;
  siblings?: ChildProfile[];
  initialCursor?: ResumeCursor;
  onBack: () => void;
  onOpenBedtimeMemory?: (seedText: string, targetChildId?: string) => void;
}

type OutingTab = "plans" | "places" | "packing";

export function WeekendOutingView({
  child,
  siblings,
  initialCursor,
  onBack,
  onOpenBedtimeMemory,
}: Props): ReactElement {
  const familyChildren = siblings && siblings.length > 0 ? siblings : [child];
  const initialWishTitle =
    typeof initialCursor?.wish_title === "string" ? initialCursor.wish_title.trim() : "";
  const initialTab: OutingTab =
    initialCursor?.tab === "places" || initialCursor?.tab === "packing"
      ? initialCursor.tab
      : "plans";

  const [tab, setTab] = useState<OutingTab>(initialTab);
  const [places, setPlaces] = useState<OutingPlace[]>([]);
  const [plans, setPlans] = useState<OutingPlan[]>([]);
  const [templates, setTemplates] = useState<OutingPackingTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");
  const [builderOpen, setBuilderOpen] = useState(Boolean(initialWishTitle));
  const [builderTitle, setBuilderTitle] = useState(initialWishTitle);
  const [builderPlaceId, setBuilderPlaceId] = useState("");
  const [editingPlace, setEditingPlace] = useState<OutingPlace | null>(null);
  const [printPlan, setPrintPlan] = useState<OutingPlan | null>(null);
  const [recapPlan, setRecapPlan] = useState<OutingPlan | null>(null);
  const [rainOnly, setRainOnly] = useState(false);
  const [searchQ, setSearchQ] = useState("");
  const loadSeqRef = useRef(0);

  const loadAll = useCallback(async () => {
    const seq = ++loadSeqRef.current;
    setLoading(true);
    setLoadError("");
    try {
      const [pls, plns, tpls] = await Promise.all([
        apiClient.listOutingPlaces(),
        apiClient.listOutingPlans(),
        apiClient.listOutingPackingTemplates(),
      ]);
      if (loadSeqRef.current !== seq) return;
      setPlaces(pls);
      setPlans(plns);
      setTemplates(tpls);
      if (plns.length === 0) setBuilderOpen(true);
    } catch (err: unknown) {
      if (loadSeqRef.current !== seq) return;
      setLoadError(err instanceof Error ? err.message : "周末亲子数据加载失败，请重试");
    } finally {
      if (loadSeqRef.current === seq) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
    return () => {
      loadSeqRef.current += 1;
    };
  }, [loadAll]);

  useEffect(() => {
    if (initialWishTitle) {
      setTab("plans");
      setBuilderTitle(initialWishTitle);
      setBuilderOpen(true);
    }
  }, [initialWishTitle]);

  const runAction = async (fn: () => Promise<void>, fallbackErr: string, okMsg?: string): Promise<boolean> => {
    if (busy) return false;
    setBusy(true);
    setActionError("");
    if (okMsg) setNotice("");
    try {
      await fn();
      if (okMsg) setNotice(okMsg);
      return true;
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : fallbackErr);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const handleGeneratePlan = (req: GenerateOutingPlanReq) =>
    runAction(
      async () => {
        const created = await apiClient.generateOutingPlan(req);
        setPlans((prev) => [created, ...prev]);
        setBuilderOpen(false);
        setBuilderPlaceId("");
        playSuccessChime();
      },
      "生成出游方案失败，请重试",
      "已生成晴雨双方案与零屏寻宝 BINGO！",
    );

  const handleCreateManualPlan = (req: CreateOutingPlanReq) =>
    runAction(
      async () => {
        const created = await apiClient.createOutingPlan(req);
        setPlans((prev) => [created, ...prev]);
        setBuilderOpen(false);
      },
      "创建出游计划失败",
      "已保存空白出游计划。",
    );

  const handlePatchPlan = (planId: string, req: UpdateOutingPlanReq) => {
    void runAction(async () => {
      const updated = await apiClient.updateOutingPlan(planId, req);
      setPlans((prev) => prev.map((p) => (p.id === planId ? updated : p)));
    }, "更新出游计划失败");
  };

  const handleDeletePlan = (planId: string) => {
    void runAction(
      async () => {
        await apiClient.deleteOutingPlan(planId);
        setPlans((prev) => prev.filter((p) => p.id !== planId));
      },
      "删除出游计划失败",
      "已删除该出游计划。",
    );
  };

  const handleCompletePlan = async (
    planId: string,
    req: CompleteOutingPlanReq,
  ): Promise<OutingPlanCompleteResult | null> => {
    if (busy) return null;
    setBusy(true);
    setActionError("");
    try {
      const res = await apiClient.completeOutingPlan(planId, req);
      setPlans((prev) => prev.map((p) => (p.id === planId ? res.plan : p)));
      if (!res.already_completed) {
        playSuccessChime();
        try {
          const refreshedPlaces = await apiClient.listOutingPlaces();
          setPlaces(refreshedPlaces);
        } catch {
          setNotice("出游复盘已保存！地点访问次数刷新失败，可稍后重新加载。");
        }
      }
      return res;
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : "提交复盘失败，请重试");
      return null;
    } finally {
      setBusy(false);
    }
  };

  const handleSavePlace = (req: CreateOutingPlaceReq, placeId?: string) =>
    runAction(
      async () => {
        if (placeId) {
          const updated = await apiClient.updateOutingPlace(placeId, req);
          setPlaces((prev) => prev.map((p) => (p.id === placeId ? updated : p)));
          setEditingPlace(null);
        } else {
          const created = await apiClient.createOutingPlace(req);
          setPlaces((prev) => [created, ...prev]);
        }
      },
      "保存宝藏去处失败",
      placeId ? "已更新宝藏去处。" : "已加入宝藏去处库！",
    );

  const handleDeletePlace = (placeId: string) => {
    void runAction(
      async () => {
        await apiClient.deleteOutingPlace(placeId);
        setPlaces((prev) => prev.filter((p) => p.id !== placeId));
        setPlans((prev) => prev.map((pl) => (pl.place_id === placeId ? { ...pl, place_id: null } : pl)));
      },
      "删除去处失败",
      "已移除该宝藏去处。",
    );
  };

  const filteredPlaces = places.filter((p) => {
    if (rainOnly && !p.rain_friendly) return false;
    if (searchQ.trim()) {
      const kw = searchQ.trim().toLowerCase();
      const hay = `${p.name_zh} ${p.pitfall_notes_zh} ${p.tags.join(" ")}`.toLowerCase();
      if (!hay.includes(kw)) return false;
    }
    return true;
  });

  return (
    <div className="mx-auto flex min-h-screen max-w-5xl flex-col gap-5 px-4 pb-12 pt-3 sm:px-8 sm:pt-5">
      <header className="sticky top-2 z-20 flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[#2B241E]/12 bg-[#FAF5EB]/92 px-3.5 py-2.5 shadow-[0_6px_20px_-8px_rgba(74,52,30,0.14)] backdrop-blur-md">
        <button type="button" onClick={() => { playTapPop(); onBack(); }} className="tactile-btn inline-flex items-center gap-1.5 rounded-xl border-[#2B241E]/22 bg-[#FFFDF8] px-3.5 py-1.5 text-sm font-extrabold text-[#2B241E]">
          <ArrowLeft className="h-4 w-4" /> 返回
        </button>
        <div className="flex flex-wrap items-center gap-1.5">
          {([["plans", "出游计划", CalendarRange], ["places", "宝藏去处", MapPin], ["packing", "打包模板", Package]] as const).map(([id, label, Icon]) => (
            <button key={id} type="button" aria-pressed={tab === id} onClick={() => setTab(id)}
              className={`inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-extrabold transition ${tab === id ? "bg-[#388660] text-white" : "border border-[#2B241E]/18 bg-white text-[#68594B]"}`}>
              <Icon className="h-3.5 w-3.5" /> {label}
            </button>
          ))}
        </div>
      </header>

      <section className="paper-card flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-gradient-to-br from-[#EDF9F2] via-[#FFFDF8] to-[#FEF6E0] p-5">
        <div>
          <h1 className="text-2xl font-extrabold text-[#2B241E]">周末亲子 · 出游副驾驶</h1>
          <p className="mt-1 text-xs font-semibold text-[#68594B] sm:text-sm">
            私家宝藏去处、晴雨双方案、零屏寻宝 BINGO 打印，复盘自动联动小脚印成长册、家庭时光与晚安故事。
          </p>
        </div>
        {tab === "plans" && !builderOpen && (
          <button type="button" onClick={() => { setBuilderTitle(""); setBuilderPlaceId(""); setBuilderOpen(true); }}
            className="tactile-btn inline-flex items-center gap-1.5 rounded-full border-[#225C3E] bg-[#388660] px-4 py-2 text-xs font-extrabold text-white">
            <Plus className="h-4 w-4" /> 新建出游计划
          </button>
        )}
      </section>

      {notice && <p role="status" className="rounded-2xl bg-[#EDF9F2] px-4 py-2 text-center text-xs font-extrabold text-[#225C3E]">{notice}</p>}
      {actionError && <p role="alert" className="rounded-2xl bg-[#FFF5EE] px-4 py-2 text-center text-xs font-extrabold text-[#D96B43]">{actionError}</p>}

      {loadError ? (
        <InlineRetryCard message={loadError} onRetry={() => void loadAll()} retryLabel="重新加载周末亲子" />
      ) : loading ? (
        <p className="py-12 text-center text-sm font-bold text-[#68594B]">正在展开周末出游地图...</p>
      ) : tab === "plans" ? (
        <div className="flex flex-col gap-4">
          {builderOpen && (
            <OutingPlanBuilder
              childrenList={familyChildren} places={places} templates={templates} busy={busy}
              initialTitle={builderTitle} initialPlaceId={builderPlaceId}
              onGenerate={handleGeneratePlan} onCreateManual={handleCreateManualPlan}
              onClose={plans.length > 0 ? () => setBuilderOpen(false) : undefined}
            />
          )}
          {plans.length === 0 ? (
            <p className="rounded-3xl bg-[#FAF6EE] p-8 text-center text-sm font-bold text-[#68594B]">
              还没有出游计划，点上方「AI 生成晴雨双方案」规划第一个零屏周末吧！
            </p>
          ) : (
            plans.map((plan) => (
              <OutingPlanCard
                key={plan.id} plan={plan} childrenList={familyChildren} busy={busy}
                onPatch={handlePatchPlan} onOpenPrint={setPrintPlan} onOpenRecap={setRecapPlan}
                onTellBedtime={(pl) => onOpenBedtimeMemory?.(pl.bedtime_memory_seed_zh || `今天我们去了「${pl.place_name_zh || pl.title_zh}」`, pl.participant_child_ids[0])}
                onDelete={handleDeletePlan}
              />
            ))
          )}
        </div>
      ) : tab === "places" ? (
        <div className="flex flex-col gap-4">
          <OutingPlaceForm editing={editingPlace} busy={busy} onSave={handleSavePlace} onCancel={() => setEditingPlace(null)} />
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
            <input type="text" value={searchQ} onChange={(e) => setSearchQ(e.target.value)} placeholder="搜索去处或避坑关键词..."
              className="min-w-[180px] flex-1 rounded-xl border border-[#2B241E]/20 bg-white px-3 py-1.5" />
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#2B241E]/20 bg-white px-3 py-1.5">
              <input type="checkbox" checked={rainOnly} onChange={(e) => setRainOnly(e.target.checked)} /> 仅看雨天可用
            </label>
          </div>
          {filteredPlaces.length === 0 ? (
            <p className="rounded-3xl bg-[#FAF6EE] p-8 text-center text-sm font-bold text-[#68594B]">暂无匹配的宝藏去处，先在上方收藏第一个遛娃点吧。</p>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {filteredPlaces.map((pl) => (
                <OutingPlaceCard
                  key={pl.id} place={pl} busy={busy} onEdit={setEditingPlace} onDelete={handleDeletePlace}
                  onPlanHere={(p) => { setBuilderPlaceId(p.id); setBuilderTitle(`周末打卡 · ${p.name_zh}`); setTab("plans"); setBuilderOpen(true); }}
                />
              ))}
            </div>
          )}
        </div>
      ) : (
        <OutingPackingPanel
          templates={templates} busy={busy}
          onCreate={(req: CreatePackingTemplateReq) => runAction(async () => { const c = await apiClient.createOutingPackingTemplate(req); setTemplates((prev) => [...prev, c]); }, "创建模板失败", "已保存打包模板。")}
          onUpdate={(id, req: UpdatePackingTemplateReq) => runAction(async () => { const u = await apiClient.updateOutingPackingTemplate(id, req); setTemplates((prev) => prev.map((t) => (t.id === id ? u : t))); }, "更新模板失败")}
          onDelete={(id) => void runAction(async () => { await apiClient.deleteOutingPackingTemplate(id); setTemplates((prev) => prev.filter((t) => t.id !== id)); }, "删除模板失败", "已删除模板。")}
        />
      )}

      {printPlan && <OutingBingoPrint plan={printPlan} onClose={() => setPrintPlan(null)} />}
      {recapPlan && (
        <OutingRecapModal
          plan={recapPlan} childrenList={familyChildren} uploadChildId={child.id} busy={busy}
          onSubmit={handleCompletePlan}
          onTellBedtime={(seed, cid) => { setRecapPlan(null); onOpenBedtimeMemory?.(seed, cid); }}
          onClose={() => setRecapPlan(null)}
        />
      )}
    </div>
  );
}
