import { ArrowLeft, CheckCircle2, Printer, RefreshCw } from "lucide-react";
import { type ReactElement, useEffect, useState } from "react";
import { apiClient } from "../services/apiClient";
import { formatPrintableCheckinToast, nextWorksheetSeed } from "../services/printableState";
import { playSuccessChime } from "../speech/soundEffects";
import type { PrintableSubject, PrintableWorksheetDTO } from "../types/api";
import { InlineRetryCard } from "../visualizers/InlineRetryCard";
import { PrintableAnswerPage } from "../visualizers/PrintableAnswerPage";
import { PrintableEnglishMatch } from "../visualizers/printable/PrintableEnglishMatch";
import { PrintableMathCard } from "../visualizers/printable/PrintableMathCard";
import { PrintableSpatialSheet } from "../visualizers/printable/PrintableSpatialSheet";
import { PrintableTracingSheet } from "../visualizers/printable/PrintableTracingSheet";
import { TokenIllustration } from "../visualizers/SvgIcons";
import "../styles/print.css";

interface Props {
  childId: string;
  initialWeakOnly?: boolean;
  onBack: () => void;
}

const SUBJECT_TABS: Array<{ id: PrintableSubject; label: string }> = [
  { id: "both", label: "综合" },
  { id: "math", label: "数学" },
  { id: "english", label: "英语连线" },
  { id: "tracing", label: "描红" },
  { id: "spatial", label: "空间时钟" },
];

export function PrintableWorksheetView({
  childId,
  initialWeakOnly = false,
  onBack,
}: Props): ReactElement {
  const [sheet, setSheet] = useState<PrintableWorksheetDTO | null>(null);
  const [loadError, setLoadError] = useState("");
  const [reloadSeq, setReloadSeq] = useState(0);
  const [subject, setSubject] = useState<PrintableSubject>("both");
  const [difficulty, setDifficulty] = useState<1 | 2>(1);
  const [weakOnly, setWeakOnly] = useState(initialWeakOnly);
  const [seed, setSeed] = useState<number | undefined>();
  const [showAnswers, setShowAnswers] = useState(false);
  const [loading, setLoading] = useState(true);
  const [checkingIn, setCheckingIn] = useState(false);
  const [checkinToast, setCheckinToast] = useState("");
  const [checkedSeeds, setCheckedSeeds] = useState<string[]>([]);

  useEffect(() => {
    let cancelled = false;
    setLoadError("");
    setLoading(true);
    apiClient
      .getPrintableWorksheet(childId, { seed, subject, difficulty, weakOnly })
      .then((res) => {
        if (!cancelled) setSheet(res);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : "练习纸生成失败，请重试");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [childId, difficulty, reloadSeq, seed, subject, weakOnly]);

  const currentSeedKey = sheet ? `${sheet.generated_date}:${sheet.seed}` : "";
  const alreadyChecked = Boolean(currentSeedKey && checkedSeeds.includes(currentSeedKey));

  const handleCompleteCheckin = async () => {
    if (!sheet || checkingIn || alreadyChecked) return;
    setCheckingIn(true);
    setCheckinToast("");
    try {
      const res = await apiClient.completePrintableWorksheet(childId, {
        seed: sheet.seed,
        worksheetDate: sheet.generated_date,
        skillIds: sheet.skill_ids ?? [],
      });
      if (res.awarded) playSuccessChime();
      setCheckinToast(formatPrintableCheckinToast(res));
      setCheckedSeeds((prev) =>
        prev.includes(currentSeedKey) ? prev : [...prev, currentSeedKey],
      );
    } catch (err: unknown) {
      setCheckinToast(err instanceof Error ? err.message : "打卡失败，请稍后重试");
    } finally {
      setCheckingIn(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6">
      <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-2.5">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#2B241E] bg-[#FFFDF8] px-4 py-2 text-sm font-bold"
        >
          <ArrowLeft className="h-4 w-4" /> 返回学习档案与打印台
        </button>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={loading || !sheet || Boolean(loadError) || checkingIn || alreadyChecked}
            onClick={() => void handleCompleteCheckin()}
            className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#D89216] bg-[#FEF6E0] px-4 py-2 text-sm font-extrabold text-[#7D520A] hover:bg-[#FCE8B2] disabled:opacity-55"
          >
            <CheckCircle2 className="h-4 w-4" />
            {alreadyChecked ? "已打卡" : checkingIn ? "打卡中…" : "纸面练习已完成打卡（+3⭐）"}
          </button>
          <button
            type="button"
            disabled={loading || !sheet || Boolean(loadError)}
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-xl border-2 border-[#2B241E] bg-[#388660] px-4 py-2 text-sm font-extrabold text-white disabled:opacity-45"
          >
            <Printer className="h-4 w-4" /> 打印 / 导出 A4 PDF
          </button>
        </div>
      </div>

      {checkinToast && (
        <div role="status" className="no-print mb-4 rounded-2xl border-2 border-[#388660]/40 bg-[#EDF9F2] px-4 py-2.5 text-center text-sm font-extrabold text-[#225C3E]">
          ✨ {checkinToast}
        </div>
      )}

      <div className="no-print mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#2B241E]/15 bg-[#FAF6EE] p-3 text-xs font-bold sm:text-sm">
        <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="练习纸模板">
          {SUBJECT_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={subject === tab.id}
              onClick={() => setSubject(tab.id)}
              className={`rounded-full border px-3 py-1.5 transition ${
                subject === tab.id
                  ? "border-[#2B241E] bg-[#F6D58E] font-extrabold text-[#2B241E]"
                  : "border-[#2B241E]/15 bg-white text-[#68594B]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <label className="inline-flex items-center gap-1">
            难度
            <select
              aria-label="练习纸难度"
              value={difficulty}
              onChange={(event) => setDifficulty(Number(event.target.value) === 2 ? 2 : 1)}
              className="rounded-lg border bg-white px-2 py-1"
            >
              <option value={1}>基础 (1)</option>
              <option value={2}>进阶 (2)</option>
            </select>
          </label>
          <button
            type="button"
            disabled={loading || !sheet}
            onClick={() => setSeed(nextWorksheetSeed(sheet?.seed ?? seed ?? 0))}
            className="inline-flex items-center gap-1 rounded-lg border bg-white px-2.5 py-1 disabled:opacity-40"
          >
            <RefreshCw className="h-3.5 w-3.5" /> 换一套题
          </button>
          <label className="inline-flex items-center gap-1.5">
            <input
              type="checkbox"
              checked={weakOnly}
              onChange={(event) => setWeakOnly(event.target.checked)}
            />
            仅练薄弱项
          </label>
          <label className="inline-flex items-center gap-1.5">
            <input
              type="checkbox"
              checked={showAnswers}
              onChange={(event) => setShowAnswers(event.target.checked)}
            />
            答案页
          </label>
        </div>
      </div>

      {loadError ? (
        <InlineRetryCard
          message={loadError}
          onRetry={() => setReloadSeq((n) => n + 1)}
          retryLabel="重新排版练习纸"
        />
      ) : loading || !sheet ? (
        <p className="py-12 text-center font-bold">正在排版今日专属练习纸...</p>
      ) : (
        <div className="worksheet-document rounded-2xl border-2 border-[#2B241E] bg-white p-6 text-[#111111] sm:p-8">
          <header className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#2B241E] pb-3">
            <div className="flex items-center gap-2.5">
              {sheet.theme_icon_key && <TokenIllustration iconKey={sheet.theme_icon_key} size={36} />}
              <div>
                <h1 className="text-xl font-extrabold sm:text-2xl">
                  {sheet.child_name}的专属练习纸（{sheet.math_stage} / {sheet.english_stage} · 难度 {sheet.difficulty ?? difficulty}）
                </h1>
                {(sheet.theme_label_zh || sheet.weak_only) && (
                  <p className="text-xs font-bold text-[#68594B]">
                    {sheet.weak_only ? "薄弱项专项巩固" : ""}
                    {sheet.weak_only && sheet.theme_label_zh ? " · " : ""}
                    {sheet.theme_label_zh ? `兴趣主题：${sheet.theme_label_zh}` : ""}
                  </p>
                )}
              </div>
            </div>
            <span className="text-sm font-semibold">{sheet.generated_date}</span>
          </header>

          <p className="mt-3 rounded-xl bg-[#FAF6EE] px-4 py-2.5 text-sm font-semibold">
            {sheet.offline_game_tip_zh}
          </p>

          {sheet.math_items.length > 0 && (
            <>
              <h2 className="mb-3 mt-6 text-lg font-extrabold">动手画一画 · 数感与思维练习</h2>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {sheet.math_items.map((item, idx) => (
                  <PrintableMathCard key={`math-${idx}`} item={item} index={idx} />
                ))}
              </div>
            </>
          )}

          {sheet.english_match_pairs && sheet.english_match_pairs.left_items.length > 0 && (
            <>
              <h2 className="mb-3 mt-7 text-lg font-extrabold">
                爸妈读英文 · 左图右词连一连
              </h2>
              <PrintableEnglishMatch matchPairs={sheet.english_match_pairs} />
            </>
          )}

          {sheet.tracing_items && sheet.tracing_items.length > 0 && (
            <div className="mt-6">
              <PrintableTracingSheet items={sheet.tracing_items} difficulty={sheet.difficulty ?? difficulty} />
            </div>
          )}

          {sheet.spatial_items && sheet.spatial_items.length > 0 && (
            <div className="mt-6">
              <PrintableSpatialSheet items={sheet.spatial_items} />
            </div>
          )}

          {showAnswers && (
            <PrintableAnswerPage
              answers={sheet.answer_key}
              matchPairs={sheet.english_match_pairs}
            />
          )}
        </div>
      )}
    </div>
  );
}
