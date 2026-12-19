import { ArrowLeft, Compass, RefreshCcw, Settings2, ShieldCheck, Users } from "lucide-react";
import { type ReactElement, useCallback, useEffect, useRef, useState } from "react";
import { apiClient, setActiveParentPin } from "../services/apiClient";
import { useAuth } from "../services/authContext";
import type { StudioChoice } from "../data/studioCatalog";
import type { ChildProfile, ParentDashboardDTO, ParentPinStatus, ResumeCursor, UpdateChildReq } from "../types/api";
import { AddChildCard } from "../visualizers/AddChildCard";
import { InlineRetryCard } from "../visualizers/InlineRetryCard";
import { InviteManagerPanel } from "../visualizers/InviteManagerPanel";
import { ParentBudgetBanner } from "../visualizers/ParentBudgetBanner";
import { ParentChildCard } from "../visualizers/ParentChildCard";
import { QuotaProgressCard } from "../visualizers/QuotaProgressCard";
import { AccountSecurityPanel } from "../visualizers/AccountSecurityPanel";
import { AdminUserGovernancePanel } from "../visualizers/AdminUserGovernancePanel";

interface Props {
  onExit: () => void;
  onOpenPrintable: (childId: string, weakOnly?: boolean) => void;
  onOpenChildStudio?: (child: ChildProfile, studio: StudioChoice, cursor?: ResumeCursor) => void;
  onPinStatusChanged?: (next: ParentPinStatus, verifiedPin?: string) => void;
  parentPin?: string;
}

export function ParentConsoleView({
  onExit,
  onOpenPrintable,
  onOpenChildStudio,
  onPinStatusChanged,
  parentPin = "",
}: Props): ReactElement {
  const [dash, setDash] = useState<ParentDashboardDTO | null>(null);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [savingIds, setSavingIds] = useState<Set<string>>(() => new Set());
  const reloadSeqRef = useRef(0);
  const { user } = useAuth();
  const [tab, setTab] = useState<"children" | "security" | "admin">("children");

  useEffect(() => {
    setActiveParentPin(parentPin);
    return () => setActiveParentPin("");
  }, [parentPin]);

  const reload = useCallback(async () => {
    const seq = reloadSeqRef.current + 1;
    reloadSeqRef.current = seq;
    setLoadError("");
    try {
      const res = await apiClient.getParentDashboard();
      if (reloadSeqRef.current !== seq) return;
      setDash(res);
      setActionError("");
    } catch (err: unknown) {
      if (reloadSeqRef.current !== seq) return;
      setLoadError(err instanceof Error ? err.message : "学情档案加载失败，请重试");
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const runChildTask = async (
    childId: string,
    task: () => Promise<unknown>,
    fallbackError: string,
  ) => {
    if (savingIds.has(childId)) return;
    setSavingIds((prev) => new Set(prev).add(childId));
    setActionError("");
    try {
      await task();
      await reload();
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : fallbackError);
    } finally {
      setSavingIds((prev) => {
        const next = new Set(prev);
        next.delete(childId);
        return next;
      });
    }
  };

  const handleUpdateProfile = (childId: string, patch: UpdateChildReq, fallbackError: string) => {
    const withPin = parentPin && patch.mode !== undefined ? { ...patch, parent_pin: parentPin } : patch;
    void runChildTask(childId, () => apiClient.updateChildProfile(childId, withPin), fallbackError);
  };

  const handleDeleteChild = (childId: string) => {
    void runChildTask(
      childId,
      () => apiClient.deleteChild(childId),
      "删除孩子档案失败，请稍后重试",
    );
  };

  return (
    <div className="mx-auto flex min-h-screen max-w-5xl flex-col gap-6 px-4 pb-10 pt-3 sm:px-6 sm:pt-5">
      <header className="sticky top-2 z-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#2B241E]/12 bg-[#FAF5EB]/92 px-3.5 py-2.5 shadow-[0_6px_20px_-8px_rgba(74,52,30,0.14)] backdrop-blur-md">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onExit}
            className="tactile-btn inline-flex items-center gap-1.5 rounded-xl border-[#2B241E]/22 bg-[#FFFDF8] px-3.5 py-1.5 text-sm font-extrabold text-[#2B241E] hover:bg-[#F3EAD8]"
          >
            <ArrowLeft className="h-4 w-4" /> 返回门厅
          </button>
          <h1 className="text-lg font-extrabold text-[#2B241E] sm:text-xl">
            学习档案、心愿台与打印中心
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {dash && dash.children.length > 0 && onOpenChildStudio && (
            <button
              type="button"
              onClick={() => onOpenChildStudio(dash.children[0], "weekend_outing", { tab: "plans" })}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#388660]/40 bg-[#EDF9F2] px-3.5 py-1.5 text-xs font-extrabold text-[#225C3E] transition hover:bg-[#DDF2E5] sm:text-sm"
            >
              <Compass className="h-3.5 w-3.5" /> 周末亲子出游
            </button>
          )}
          <button
            type="button"
            onClick={() => void reload()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#2B241E]/15 bg-[#FFFDF8] px-3.5 py-1.5 text-xs font-extrabold text-[#43372C] transition hover:bg-[#F3EAD8] sm:text-sm"
          >
            <RefreshCcw className="h-3.5 w-3.5" /> 刷新数据
          </button>
        </div>
      </header>

      <nav
        aria-label="家长控制台分区"
        className="inline-flex flex-wrap gap-1.5 self-start rounded-2xl border border-[#2B241E]/12 bg-[#F3EAD8]/70 p-1.5"
      >
        {(
          [
            ["children", "孩子档案与成长", Users],
            ["security", "账号与设备安全", ShieldCheck],
            ...(user?.role === "admin" ? [["admin", "管理员治理", Settings2] as const] : []),
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            aria-pressed={tab === id}
            onClick={() => setTab(id)}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-extrabold transition ${
              tab === id
                ? "bg-[#FFFDF8] text-[#2B241E] shadow-xs ring-1 ring-[#2B241E]/15"
                : "text-[#68594B] hover:text-[#2B241E]"
            }`}
          >
            <Icon className="h-4 w-4 text-[#D96B43]" />
            {label}
          </button>
        ))}
      </nav>
      {tab === "security" && <AccountSecurityPanel onPinStatusChanged={onPinStatusChanged} />}
      {tab === "admin" && user?.role === "admin" && <><AdminUserGovernancePanel /><InviteManagerPanel /></>}

      {tab === "children" && actionError && (
        <div className="rounded-2xl border-2 border-[#D96B43] bg-[#FFF5EE] px-4 py-3 text-sm font-bold text-[#D96B43]">
          {actionError}
        </div>
      )}

      {tab !== "children" ? null : loadError ? (
        <InlineRetryCard message={loadError} onRetry={() => void reload()} retryLabel="重新读取档案" />
      ) : !dash ? (
        <p className="py-12 text-center font-bold text-[#68594B]">正在读取本地学情档案...</p>
      ) : (
        <>
          {user && user.role === "admin" && <ParentBudgetBanner budget={dash.budget} />}
          {dash.quota && <QuotaProgressCard quota={dash.quota} />}

          <AddChildCard
            title="新增孩子档案"
            submitLabel="添加档案"
            onCreated={() => void reload()}
          />

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {dash.children.map((child) => (
              <ParentChildCard
                key={child.id}
                child={child}
                masteryList={dash.mastery_by_child[child.id] ?? []}
                reviewQueue={dash.review_queues?.[child.id] ?? null}
                starSummary={dash.star_summaries?.[child.id] ?? null}
                wishes={dash.wishes_by_child?.[child.id] ?? []}
                report={dash.reports[child.id] ?? null}
                stickers={dash.stickers_by_child[child.id] ?? []}
                saving={savingIds.has(child.id)}
                onUpdateProfile={(patch, fallbackError) =>
                  handleUpdateProfile(child.id, patch, fallbackError)
                }
                onDelete={() => handleDeleteChild(child.id)}
                onOpenPrintable={(weakOnly) => onOpenPrintable(child.id, weakOnly)}
                onOpenStudio={onOpenChildStudio ? (studio, cursor) => onOpenChildStudio(child, studio, cursor) : undefined}
                onRefresh={() => void reload()}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
