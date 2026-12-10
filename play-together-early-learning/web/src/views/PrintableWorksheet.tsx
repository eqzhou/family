import { ArrowLeft, Printer } from "lucide-react";
import { type ReactElement, useEffect, useState } from "react";
import { apiClient } from "../services/apiClient";
import type { PrintableSubject, PrintableWorksheetDTO } from "../types/api";
import { nextWorksheetSeed } from "../services/printableState";
import { PrintableAnswerPage } from "../visualizers/PrintableAnswerPage";
import "../styles/print.css";
import { InlineRetryCard } from "../visualizers/InlineRetryCard";
import { TokenIllustration } from "../visualizers/SvgIcons";

interface Props {
  childId: string;
  onBack: () => void;
}

export function PrintableWorksheetView({ childId, onBack }: Props): ReactElement {
  const [sheet, setSheet] = useState<PrintableWorksheetDTO | null>(null);
  const [loadError, setLoadError] = useState("");
  const [reloadSeq, setReloadSeq] = useState(0);
  const [subject, setSubject] = useState<PrintableSubject>("both");
  const [seed, setSeed] = useState<number | undefined>();
  const [showAnswers, setShowAnswers] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoadError("");
    setLoading(true);
    apiClient
      .getPrintableWorksheet(childId, { seed, subject })
      .then((res) => {
        if (!cancelled) setSheet(res);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : "练习纸生成失败，请重试");
        }
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => {
      cancelled = true;
    };
  }, [childId, reloadSeq, seed, subject]);

  return (
    <div className="mx-auto max-w-3xl px-6 py-6">
      <div className="no-print mb-6 flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#2B241E] bg-[#FFFDF8] px-4 py-2 font-bold"
        >
          <ArrowLeft className="h-4 w-4" /> 返回学习档案与打印台
        </button>
        <button
          type="button"
          disabled={loading || !sheet || Boolean(loadError)}
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 rounded-xl border-2 border-[#2B241E] bg-[#388660] px-5 py-2.5 font-extrabold text-white disabled:opacity-45"
        >
          <Printer className="h-5 w-5" /> 连接打印机 / 导出 A4 PDF
        </button>
      </div>
      <div className="no-print mb-5 flex flex-wrap items-center gap-3 text-sm font-bold">
        <label>学科 <select aria-label="练习纸学科" value={subject} onChange={(event) => setSubject(event.target.value as PrintableSubject)} className="rounded-xl border bg-white p-2">
          <option value="both">综合</option><option value="math">仅数学</option><option value="english">仅英语</option>
        </select></label>
        <button type="button" disabled={loading || !sheet} onClick={() => setSeed(nextWorksheetSeed(sheet?.seed ?? seed ?? 0))} className="rounded-xl border bg-white p-2 disabled:opacity-40">换一套题</button>
        <label className="flex items-center gap-2"><input type="checkbox" checked={showAnswers} onChange={(event) => setShowAnswers(event.target.checked)} />显示 / 打印家长参考答案页</label>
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
        <div className="worksheet-document rounded-2xl border-2 border-[#2B241E] bg-white p-8 text-[#111111]">
          <header className="flex items-baseline justify-between border-b-2 border-[#2B241E] pb-3">
            <h1 className="text-2xl font-extrabold">
              {sheet.child_name}的专属数感与双语游戏单（{sheet.math_stage} / {sheet.english_stage}）
            </h1>
            <span className="text-sm font-semibold">{sheet.generated_date}</span>
          </header>

          <p className="mt-3 rounded-xl bg-[#FAF6EE] px-4 py-2.5 text-sm font-semibold">
            {sheet.offline_game_tip_zh}
          </p>

          {sheet.math_items.length > 0 && <h2 className="mt-6 mb-3 text-lg font-extrabold">手指点一点 · 数感与分合涂色</h2>}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {sheet.math_items.map((item, idx) => {
              const iconPx = item.count_a + item.count_b > 12 ? 26 : 32;
              return (
                <div key={idx} className="worksheet-question rounded-xl border border-[#2B241E]/40 p-4">
                  <p className="text-sm font-bold">{item.prompt_zh}</p>
                  <div className="my-3 flex flex-col gap-2">
                    <div className="flex flex-wrap items-center gap-1.5 rounded-lg bg-[#FAF6EE]/70 p-2">
                      {Array.from({ length: item.count_a }, (_, i) => (
                        <TokenIllustration key={`a-${i}`} iconKey={item.icon_key} size={iconPx} />
                      ))}
                    </div>
                    {item.count_b > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-dashed border-[#2F72B0]/40 bg-[#F4F9FE] p-2">
                        {Array.from({ length: item.count_b }, (_, i) => (
                          <TokenIllustration
                            key={`b-${i}`}
                            iconKey="star"
                            size={iconPx}
                            tintHex="#3578B8"
                          />
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center justify-between border-t border-dashed border-[#2B241E]/30 pt-2">
                    <span className="font-bold">{item.equation_display}</span>
                    <span className="inline-block h-8 w-16 rounded-lg border-2 border-[#2B241E]" />
                  </div>
                </div>
              );
            })}
          </div>

          {sheet.english_items.length > 0 && <h2 className="mt-7 mb-3 text-lg font-extrabold">
            爸妈读英文 · 听音指图连一连
          </h2>}
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {sheet.english_items.map((w) => (
              <div
                key={w.id}
                className="worksheet-question flex flex-col items-center gap-2 rounded-xl border border-[#2B241E]/40 p-3"
              >
                <TokenIllustration iconKey={w.icon_key} size={52} tintHex={w.color_hex} />
                <span className="text-lg font-extrabold tracking-wide">{w.word}</span>
              </div>
            ))}
          </div>
          {showAnswers && <PrintableAnswerPage answers={sheet.answer_key} />}
        </div>
      )}
    </div>
  );
}
