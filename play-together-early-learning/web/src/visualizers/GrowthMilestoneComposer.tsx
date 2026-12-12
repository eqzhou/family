import { Plus } from "lucide-react";
import { type FormEvent, type ReactElement, useState } from "react";
import { formatLocalDateKey } from "../services/resumeUi";
import type { CreateMilestoneReq, MilestoneCategory } from "../types/api";

interface Props {
  busy: boolean;
  onSubmit: (req: CreateMilestoneReq) => Promise<boolean>;
}

const CATEGORIES: Array<{ id: MilestoneCategory; label: string; defaultIcon: string }> = [
  { id: "first_time", label: "第一次突破", defaultIcon: "trophy_crown" },
  { id: "quote", label: "童言暖语", defaultIcon: "bird" },
  { id: "body_growth", label: "身高体重", defaultIcon: "dino" },
  { id: "outing", label: "亲子出游", defaultIcon: "kite" },
  { id: "proud_moment", label: "闪光时刻", defaultIcon: "star" },
];

export function GrowthMilestoneComposer({ busy, onSubmit }: Props): ReactElement {
  const [category, setCategory] = useState<MilestoneCategory>("first_time");
  const [titleZh, setTitleZh] = useState("");
  const [noteZh, setNoteZh] = useState("");
  const [happenedDate, setHappenedDate] = useState(() => formatLocalDateKey());
  const [heightText, setHeightText] = useState("");
  const [weightText, setWeightText] = useState("");
  const [localError, setLocalError] = useState("");

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const cleanTitle = titleZh.trim();
    if (!cleanTitle) {
      setLocalError("请写一句里程碑小标题，例如：第一次自己骑两轮车");
      return;
    }
    let heightCm: number | null = null;
    let weightKg: number | null = null;
    if (heightText.trim()) {
      const parsedH = Number(heightText);
      if (!Number.isFinite(parsedH) || parsedH < 30 || parsedH > 210) {
        setLocalError("身高请填写 30–210 cm 之间的数值");
        return;
      }
      heightCm = parsedH;
    }
    if (weightText.trim()) {
      const parsedW = Number(weightText);
      if (!Number.isFinite(parsedW) || parsedW < 2 || parsedW > 120) {
        setLocalError("体重请填写 2–120 kg 之间的数值");
        return;
      }
      weightKg = parsedW;
    }
    setLocalError("");
    const icon = CATEGORIES.find((c) => c.id === category)?.defaultIcon ?? "star";
    const ok = await onSubmit({
      category,
      title_zh: cleanTitle,
      note_zh: noteZh.trim(),
      happened_date: happenedDate || null,
      icon_key: icon,
      height_cm: heightCm,
      weight_kg: weightKg,
    });
    if (ok) {
      setTitleZh("");
      setNoteZh("");
      setHeightText("");
      setWeightText("");
    }
  };

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      className="no-print paper-card flex flex-col gap-3.5 rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-extrabold text-[#2B241E]">
          记录新脚印（记录成功 +1 ⭐ 存入星星罐）
        </h2>
        <div className="flex flex-wrap gap-1.5">
          {CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              aria-pressed={category === cat.id}
              onClick={() => setCategory(cat.id)}
              className={`rounded-full border px-3 py-1 text-xs font-extrabold transition ${
                category === cat.id
                  ? "border-[#2B241E] bg-[#F6D58E] text-[#2B241E]"
                  : "border-[#2B241E]/20 bg-[#FAF6EE] text-[#68594B]"
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        <input
          type="text"
          maxLength={80}
          value={titleZh}
          onChange={(e) => setTitleZh(e.target.value)}
          placeholder="标题，如：第一次独立拼完大拼图"
          className="sm:col-span-2 rounded-xl border border-[#2B241E]/25 bg-[#FAF5EB] px-3.5 py-2 text-sm font-semibold"
        />
        <input
          type="date"
          aria-label="发生日期"
          value={happenedDate}
          onChange={(e) => setHappenedDate(e.target.value)}
          className="rounded-xl border border-[#2B241E]/25 bg-[#FAF5EB] px-3 py-2 text-sm font-semibold"
        />
      </div>

      {(category === "body_growth" || heightText || weightText) && (
        <div className="grid grid-cols-2 gap-2.5">
          <input
            type="number"
            step="0.1"
            min={30}
            max={210}
            value={heightText}
            onChange={(e) => setHeightText(e.target.value)}
            placeholder="身高 cm（可选，如 116.5）"
            className="rounded-xl border border-[#2B241E]/25 bg-[#FAF5EB] px-3.5 py-2 text-sm font-semibold"
          />
          <input
            type="number"
            step="0.1"
            min={2}
            max={120}
            value={weightText}
            onChange={(e) => setWeightText(e.target.value)}
            placeholder="体重 kg（可选，如 20.6）"
            className="rounded-xl border border-[#2B241E]/25 bg-[#FAF5EB] px-3.5 py-2 text-sm font-semibold"
          />
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2.5">
        <input
          type="text"
          maxLength={240}
          value={noteZh}
          onChange={(e) => setNoteZh(e.target.value)}
          placeholder="补充一句温暖回忆或宝贝原话（可选）"
          className="min-w-[200px] flex-1 rounded-xl border border-[#2B241E]/25 bg-[#FAF5EB] px-3.5 py-2 text-sm font-semibold"
        />
        <button
          type="submit"
          disabled={busy}
          className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#2B241E] bg-[#388660] px-5 py-2 text-sm font-extrabold text-white disabled:opacity-50"
        >
          <Plus className="h-4 w-4" /> {busy ? "保存中..." : "珍藏进成长册"}
        </button>
      </div>

      {localError && <p className="text-xs font-extrabold text-[#D96B43]">{localError}</p>}
    </form>
  );
}
