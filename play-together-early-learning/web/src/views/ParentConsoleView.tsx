import { ArrowLeft, RefreshCcw } from "lucide-react";
import { type ReactElement, useCallback, useEffect, useRef, useState } from "react";
import { apiClient } from "../services/apiClient";
import { useAuth } from "../services/authContext";
import type { ParentDashboardDTO, UpdateChildReq } from "../types/api";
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
  onOpenPrintable: (childId: string) => void;
}

export function ParentConsoleView({ onExit, onOpenPrintable }: Props): ReactElement {
  const [dash, setDash] = useState<ParentDashboardDTO | null>(null);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [savingId, setSavingId] = useState<string | null>(null);
  const reloadSeqRef = useRef(0);
  const { user } = useAuth();
  const [tab, setTab] = useState<"children" | "security" | "admin">("children");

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
    if (savingId === childId) return;
    setSavingId(childId);
    setActionError("");
    try {
      await task();
      await reload();
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : fallbackError);
    } finally {
      setSavingId(null);
    }
  };

  const handleUpdateProfile = (childId: string, patch: UpdateChildReq, fallbackError: string) => {
    void runChildTask(childId, () => apiClient.updateChildProfile(childId, patch), fallbackError);
  };

  const handleDeleteChild = (childId: string) => {
    void runChildTask(
      childId,
      () => apiClient.deleteChild(childId),
      "删除孩子档案失败，请稍后重试",
    );
  };

  return (
    <div className="mx-auto flex min-h-screen max-w-5xl flex-col gap-7 px-5 py-7">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[#2B241E]/15 pb-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#2B241E]/25 bg-[#FFFDF8] px-3.5 py-2 text-sm font-bold"
          >
            <ArrowLeft className="h-4 w-4" /> 返回门厅
          </button>
          <h1 className="text-2xl font-extrabold text-[#2B241E]">学习档案、偏好设置与打印台</h1>
        </div>
        <button
          type="button"
          onClick={() => void reload()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#F3EAD8] px-3.5 py-2 text-sm font-bold"
        >
          <RefreshCcw className="h-4 w-4" /> 刷新数据
        </button>
      </header>

      <nav aria-label="家长控制台分区" className="flex flex-wrap gap-3">
        {([ ["children", "孩子档案与成长"], ["security", "账号与设备安全"],
          ...(user?.role === "admin" ? [["admin", "管理员治理"] as const] : []),
        ] as const).map(([id, label]) => (
          <button key={id} type="button" aria-pressed={tab === id} onClick={() => setTab(id)}
            className={`rounded-xl border-2 border-[#2B241E]/25 px-4 py-2 font-bold ${tab === id ? "bg-[#F6D58E]" : "bg-white"}`}>
            {label}
          </button>
        ))}
      </nav>
      {tab === "security" && <AccountSecurityPanel />}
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
                saving={savingId === child.id}
                onUpdateProfile={(patch, fallbackError) =>
                  handleUpdateProfile(child.id, patch, fallbackError)
                }
                onDelete={() => handleDeleteChild(child.id)}
                onOpenPrintable={() => onOpenPrintable(child.id)}
                onRefresh={() => void reload()}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
