import { Check, Copy, Sparkles, X } from "lucide-react";
import { type ReactElement, useMemo, useState } from "react";
import type { GrowthAlbumResponse } from "../../types/companion";

interface Props {
  album: GrowthAlbumResponse;
  onClose: () => void;
}

export function GrowthYearReviewModal({ album, onClose }: Props): ReactElement {
  const [periodMode, setPeriodMode] = useState<"year" | "month">("year");
  const currentYear = String(new Date().getFullYear());
  const availablePeriods = useMemo(() => {
    const set = new Set<string>();
    for (const m of album.months ?? []) {
      set.add(periodMode === "year" ? m.month_key.slice(0, 4) : m.month_key);
    }
    if (set.size === 0) {
      set.add(periodMode === "year" ? currentYear : `${currentYear}-${String(new Date().getMonth() + 1).padStart(2, "0")}`);
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [album.months, periodMode, currentYear]);
  const [selectedPeriod, setSelectedPeriod] = useState(availablePeriods[0] ?? currentYear);
  const [copied, setCopied] = useState(false);
  const [copyErr, setCopyErr] = useState("");

  const activePeriod = availablePeriods.includes(selectedPeriod)
    ? selectedPeriod
    : availablePeriods[0] ?? currentYear;

  const stats = useMemo(() => {
    const entries = album.entries.filter((e) => e.occurred_date.startsWith(activePeriod));
    const counts = { milestone: 0, artwork: 0, storybook: 0, skill_badge: 0, wish_redeemed: 0, family_moment: 0 };
    for (const e of entries) counts[e.kind] += 1;
    const bodyPts = (album.body_growth.history ?? []).filter((p) => p.recorded_date.startsWith(activePeriod));
    const heights = bodyPts.map((p) => p.height_cm).filter((v): v is number => v !== null);
    const weights = bodyPts.map((p) => p.weight_kg).filter((v): v is number => v !== null);
    const heightGain = heights.length >= 2 ? Number((heights[heights.length - 1] - heights[0]).toFixed(1)) : null;
    const weightGain = weights.length >= 2 ? Number((weights[weights.length - 1] - weights[0]).toFixed(1)) : null;
    const highlights = entries.slice(0, 4).map((e) => `• ${e.occurred_date} ${e.title_zh}`);
    const shareText = [
      `👣 ${album.child_name}的${periodMode === "year" ? `${activePeriod} 年度` : `${activePeriod} 月度`}成长回顾`,
      `共珍藏 ${entries.length} 条足迹：里程碑 ${counts.milestone} · 水彩画 ${counts.artwork} · 绘本 ${counts.storybook} · 技能勋章 ${counts.skill_badge} · 家庭高光 ${counts.family_moment}`,
      heightGain !== null ? `身高变化：${heightGain >= 0 ? "+" : ""}${heightGain} cm` : "",
      weightGain !== null ? `体重变化：${weightGain >= 0 ? "+" : ""}${weightGain} kg` : "",
      ...highlights,
    ].filter(Boolean).join("\n");
    return { total: entries.length, counts, heightGain, weightGain, highlights, shareText };
  }, [album, activePeriod, periodMode]);

  const handleCopy = async () => {
    setCopyErr("");
    try {
      if (!navigator.clipboard?.writeText) throw new Error("当前浏览器不支持剪贴板 API");
      await navigator.clipboard.writeText(stats.shareText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopyErr("自动复制受限，可长按下方文字手动复制。");
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="成长回顾纪念卡"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1D1814]/75 p-4 backdrop-blur-xs"
    >
      <div className="flex max-h-[90vh] w-full max-w-xl flex-col gap-4 overflow-y-auto rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="inline-flex items-center gap-1.5 text-xl font-extrabold text-[#2B241E]">
              <Sparkles className="h-5 w-5 text-[#D89216]" />
              {album.child_name}的成长回顾卡
            </h2>
            <p className="mt-0.5 text-xs font-semibold text-[#68594B]">
              按月度或年度汇总已珍藏的足迹（基于当前已加载时间轴）。
            </p>
          </div>
          <button
            type="button"
            aria-label="关闭成长回顾"
            onClick={onClose}
            className="rounded-full border border-[#2B241E]/20 p-2 hover:bg-[#FAF6EE]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-[#2B241E]/20 bg-[#FAF6EE] p-1 text-xs font-extrabold">
            {(["year", "month"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setPeriodMode(m)}
                className={`rounded-lg px-3 py-1 ${periodMode === m ? "bg-[#F6D58E] text-[#2B241E]" : "text-[#68594B]"}`}
              >
                {m === "year" ? "年度" : "月度"}
              </button>
            ))}
          </div>
          <select
            aria-label="选择回顾区间"
            value={activePeriod}
            onChange={(e) => setSelectedPeriod(e.target.value)}
            className="rounded-xl border border-[#2B241E]/25 bg-white px-3 py-1.5 text-xs font-extrabold"
          >
            {availablePeriods.map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>
        </div>

        <div className="rounded-3xl border-2 border-[#D89216]/50 bg-gradient-to-br from-[#FFF8E6] via-[#FFFDF8] to-[#EDF9F2] p-5">
          <p className="text-lg font-extrabold text-[#2B241E]">
            {activePeriod} · 共 {stats.total} 条闪光足迹
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2 text-xs font-bold sm:grid-cols-3">
            <div className="rounded-xl bg-white/90 px-3 py-2">里程碑：{stats.counts.milestone}</div>
            <div className="rounded-xl bg-white/90 px-3 py-2">水彩画：{stats.counts.artwork}</div>
            <div className="rounded-xl bg-white/90 px-3 py-2">绘本/晚安：{stats.counts.storybook}</div>
            <div className="rounded-xl bg-white/90 px-3 py-2">技能勋章：{stats.counts.skill_badge}</div>
            <div className="rounded-xl bg-white/90 px-3 py-2">心愿兑现：{stats.counts.wish_redeemed}</div>
            <div className="rounded-xl bg-white/90 px-3 py-2">家庭高光：{stats.counts.family_moment}</div>
          </div>
          {(stats.heightGain !== null || stats.weightGain !== null) && (
            <p className="mt-3 text-xs font-extrabold text-[#225C3E]">
              {stats.heightGain !== null ? `身高变化 ${stats.heightGain >= 0 ? "+" : ""}${stats.heightGain} cm` : ""}
              {stats.heightGain !== null && stats.weightGain !== null ? " · " : ""}
              {stats.weightGain !== null ? `体重变化 ${stats.weightGain >= 0 ? "+" : ""}${stats.weightGain} kg` : ""}
            </p>
          )}
          {stats.highlights.length > 0 && (
            <ul className="mt-3 space-y-1 text-xs font-semibold text-[#43372C]">
              {stats.highlights.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          )}
        </div>

        <pre className="whitespace-pre-wrap rounded-2xl border border-[#2B241E]/12 bg-[#FAF6EE] p-3 text-xs font-semibold text-[#43372C]">
          {stats.shareText}
        </pre>
        {copyErr && <p className="text-xs font-bold text-[#D96B43]">{copyErr}</p>}

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#2B241E] bg-[#388660] px-4 py-2 text-xs font-extrabold text-white"
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? "已复制回顾文案" : "复制分享卡片文案"}
          </button>
        </div>
      </div>
    </div>
  );
}
