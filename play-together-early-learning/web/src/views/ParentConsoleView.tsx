import { ArrowLeft, Printer, RefreshCcw, Utensils } from "lucide-react";
import { type ReactElement, useCallback, useEffect, useRef, useState } from "react";
import { apiClient } from "../services/apiClient";
import type { AgeInteractionMode, ParentDashboardDTO } from "../types/api";
import { InlineRetryCard } from "../visualizers/InlineRetryCard";
import { ParentBudgetBanner } from "../visualizers/ParentBudgetBanner";
import { ParentMasteryPanel } from "../visualizers/ParentMasteryPanel";
import { TokenIllustration } from "../visualizers/SvgIcons";

interface Props {
  onExit: () => void;
  onOpenPrintable: (childId: string) => void;
}

export function ParentConsoleView({ onExit, onOpenPrintable }: Props): ReactElement {
  const [dash, setDash] = useState<ParentDashboardDTO | null>(null);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [savingId, setSavingId] = useState<string | null>(null);
  const [newInterest, setNewInterest] = useState<Record<string, string>>({});
  const reloadSeqRef = useRef(0);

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

  const handleToggleMode = async (childId: string, nextMode: AgeInteractionMode) => {
    if (savingId === childId) return;
    setSavingId(childId);
    setActionError("");
    try {
      await apiClient.updateChildProfile(childId, { mode: nextMode });
      await reload();
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : "模式切换失败，请稍后重试");
    } finally {
      setSavingId(null);
    }
  };

  const handleStageChange = async (
    childId: string,
    field: "math_stage" | "english_stage",
    value: string,
  ) => {
    if (savingId === childId) return;
    setSavingId(childId);
    setActionError("");
    try {
      await apiClient.updateChildProfile(childId, { [field]: value });
      await reload();
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : "阶段保存失败，请稍后重试");
    } finally {
      setSavingId(null);
    }
  };

  const handleUpdateInterests = async (childId: string, nextList: string[]) => {
    if (savingId === childId) return;
    setSavingId(childId);
    setActionError("");
    try {
      await apiClient.updateChildProfile(childId, { interests: nextList });
      await reload();
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : "兴趣标签保存失败，请稍后重试");
    } finally {
      setSavingId(null);
    }
  };

  const handleAddInterest = (childId: string, currentInterests: string[]) => {
    if (savingId === childId) return;
    const val = (newInterest[childId] ?? "").trim();
    if (!val || currentInterests.includes(val)) return;
    setNewInterest((m) => ({ ...m, [childId]: "" }));
    void handleUpdateInterests(childId, [...currentInterests, val]);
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

      {actionError && (
        <div className="rounded-2xl border-2 border-[#D96B43] bg-[#FFF5EE] px-4 py-3 text-sm font-bold text-[#D96B43]">
          {actionError}
        </div>
      )}

      {loadError ? (
        <InlineRetryCard message={loadError} onRetry={() => void reload()} retryLabel="重新读取档案" />
      ) : !dash ? (
        <p className="py-12 text-center font-bold text-[#68594B]">正在读取本地学情档案...</p>
      ) : (
        <>
          <ParentBudgetBanner budget={dash.budget} />

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {dash.children.map((child) => {
              const report = dash.reports[child.id];
              const masteryList = dash.mastery_by_child[child.id] ?? [];
              const stickers = dash.stickers_by_child[child.id] ?? [];

              return (
                <section
                  key={child.id}
                  className="flex flex-col gap-4 rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] p-6"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-xl font-extrabold text-[#2B241E]">
                        {child.display_name}（{child.age_years} 岁）
                      </h2>
                      <p className="text-sm text-[#68594B]">
                        已点亮技能 {masteryList.filter((m) => m.level >= 1).length} 项 · 魔法画作{" "}
                        {stickers.length} 幅
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenPrintable(child.id)}
                      className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#2B241E] bg-[#F6D58E] px-3.5 py-2 text-sm font-extrabold"
                    >
                      <Printer className="h-4 w-4" /> 打印今日 A4 练习纸
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-[#FAF6EE] p-3.5 text-sm">
                    <label className="font-bold">
                      交互模式：
                      <select
                        disabled={savingId === child.id}
                        value={child.mode}
                        onChange={(e) =>
                          void handleToggleMode(child.id, e.target.value as AgeInteractionMode)
                        }
                        className="ml-1.5 rounded-lg border border-[#2B241E]/30 bg-white px-2 py-1 font-semibold"
                      >
                        <option value="explorer">可视化语音闯关 (5岁+)</option>
                        <option value="director">父母实景导演 (3.5岁零盯屏)</option>
                      </select>
                    </label>
                    <label className="font-bold">
                      数学阶段：
                      <select
                        disabled={savingId === child.id}
                        value={child.math_stage}
                        onChange={(e) =>
                          void handleStageChange(child.id, "math_stage", e.target.value)
                        }
                        className="ml-1 rounded-lg border border-[#2B241E]/30 bg-white px-2 py-1 font-semibold disabled:opacity-50"
                      >
                        {["M0", "M1", "M2", "M3"].map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="font-bold">
                      英语阶段：
                      <select
                        disabled={savingId === child.id}
                        value={child.english_stage}
                        onChange={(e) =>
                          void handleStageChange(child.id, "english_stage", e.target.value)
                        }
                        className="ml-1 rounded-lg border border-[#2B241E]/30 bg-white px-2 py-1 font-semibold disabled:opacity-50"
                      >
                        {["E0", "E1", "E2", "E3"].map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="font-bold text-[#68594B]">孩子偏好主题（融入题目与故事）：</span>
                    {child.interests.map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        disabled={savingId === child.id}
                        onClick={() =>
                          void handleUpdateInterests(
                            child.id,
                            child.interests.filter((t) => t !== tag),
                          )
                        }
                        className="rounded-full border border-[#2B241E]/20 bg-[#FFFDF8] px-2.5 py-0.5 font-bold hover:bg-[#FFF5EE] disabled:opacity-50"
                        title="点击移除"
                      >
                        {tag} ×
                      </button>
                    ))}
                    <div className="inline-flex items-center gap-1">
                      <input
                        type="text"
                        disabled={savingId === child.id}
                        placeholder="+ 新兴趣"
                        value={newInterest[child.id] ?? ""}
                        onChange={(e) =>
                          setNewInterest((m) => ({ ...m, [child.id]: e.target.value }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                            e.preventDefault();
                            handleAddInterest(child.id, child.interests);
                          }
                        }}
                        className="w-24 rounded-full border border-[#2B241E]/25 bg-white px-2.5 py-0.5 font-semibold disabled:opacity-50"
                      />
                      <button
                        type="button"
                        disabled={savingId === child.id || !(newInterest[child.id] ?? "").trim()}
                        onClick={() => handleAddInterest(child.id, child.interests)}
                        className="rounded-full border border-[#2B241E]/25 bg-[#F6D58E] px-2 py-0.5 font-extrabold text-[#2B241E] disabled:opacity-40"
                      >
                        添加
                      </button>
                    </div>
                  </div>

                  <ParentMasteryPanel masteryList={masteryList} />

                  {report ? (
                    <div className="flex flex-col gap-3 rounded-2xl border border-[#2B241E]/15 bg-[#FAF6EE]/60 p-4">
                      <p className="font-extrabold text-[#2B241E]">{report.summary_headline}</p>
                      <ul className="list-disc space-y-1 pl-5 text-sm text-[#2B241E]">
                        {report.strengths.map((s, i) => (
                          <li key={i}>{s}</li>
                        ))}
                        {report.focus_points.map((f, i) => (
                          <li key={i} className="text-[#D96B43] font-semibold">
                            关注点：{f}
                          </li>
                        ))}
                      </ul>
                      <div className="mt-1 border-t border-[#2B241E]/10 pt-3">
                        <div className="mb-1.5 inline-flex items-center gap-1.5 text-sm font-extrabold text-[#388660]">
                          <Utensils className="h-4 w-4" /> 今晚餐桌 / 散步顺口聊建议：
                        </div>
                        <ul className="space-y-1.5 text-sm text-[#2B241E]">
                          {report.dinner_table_prompts.map((p, i) => (
                            <li key={i} className="rounded-lg bg-white px-3 py-2">
                              {p}
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  ) : (
                    <p className="rounded-2xl bg-[#FAF6EE] p-4 text-sm text-[#68594B]">
                      今日尚未完成一整轮微任务，完成后将在此自动生成 30 秒学情战报与餐桌延伸话术。
                    </p>
                  )}

                  {stickers.length > 0 && (
                    <div>
                      <p className="mb-2 text-xs font-bold text-[#68594B]">英语魔法画笔贴纸收藏：</p>
                      <div className="flex flex-wrap gap-2">
                        {stickers.slice(0, 6).map((st) => (
                          <div
                            key={st.id}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-[#2B241E]/20 bg-[#FAF6EE] px-2.5 py-1 text-xs font-bold"
                          >
                            {st.image_url ? (
                              <img
                                src={st.image_url}
                                alt={st.english_phrase}
                                className="h-6 w-6 rounded-md object-cover"
                              />
                            ) : (
                              <TokenIllustration
                                iconKey={st.icon_key}
                                size={24}
                                tintHex={st.color_hex}
                              />
                            )}
                            {st.english_phrase}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
