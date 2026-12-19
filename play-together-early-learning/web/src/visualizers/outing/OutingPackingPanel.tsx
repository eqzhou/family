import { Package, Plus, Trash2 } from "lucide-react";
import { type FormEvent, type ReactElement, useState } from "react";
import { OUTING_CATEGORY_LABELS } from "../../services/outingHelpers";
import type {
  CreatePackingTemplateReq,
  OutingCategory,
  OutingPackingTemplate,
  UpdatePackingTemplateReq,
} from "../../types/outing";

interface Props {
  templates: OutingPackingTemplate[];
  busy: boolean;
  onCreate: (req: CreatePackingTemplateReq) => Promise<boolean>;
  onUpdate: (templateId: string, req: UpdatePackingTemplateReq) => Promise<boolean>;
  onDelete: (templateId: string) => void;
}

const CATEGORIES: OutingCategory[] = ["park", "water_play", "museum", "camping", "custom"];

export function OutingPackingPanel({
  templates,
  busy,
  onCreate,
  onUpdate,
  onDelete,
}: Props): ReactElement {
  const [titleZh, setTitleZh] = useState("");
  const [category, setCategory] = useState<OutingCategory>("custom");
  const [itemsText, setItemsText] = useState("");
  const [newItemByTpl, setNewItemByTpl] = useState<Record<string, string>>({});
  const [errorMsg, setErrorMsg] = useState("");

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const cleanTitle = titleZh.trim();
    if (!cleanTitle) {
      setErrorMsg("请输入打包模板名称");
      return;
    }
    setErrorMsg("");
    const parsed = itemsText
      .split(/\n+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 30)
      .map((label, idx) => ({ id: `it_${Date.now()}_${idx}`, label_zh: label, essential: true }));
    const ok = await onCreate({ category, title_zh: cleanTitle, items: parsed });
    if (ok) {
      setTitleZh("");
      setItemsText("");
    }
  };

  const handleAddItem = async (tpl: OutingPackingTemplate) => {
    const label = (newItemByTpl[tpl.id] ?? "").trim();
    if (!label || busy) return;
    const ok = await onUpdate(tpl.id, {
      items: [...tpl.items, { id: `it_${Date.now()}`, label_zh: label, essential: true }],
    });
    if (ok) setNewItemByTpl((prev) => ({ ...prev, [tpl.id]: "" }));
  };

  const handleRemoveItem = (tpl: OutingPackingTemplate, itemId: string) => {
    if (busy) return;
    void onUpdate(tpl.id, { items: tpl.items.filter((it) => it.id !== itemId) });
  };

  return (
    <div className="flex flex-col gap-4">
      <form
        onSubmit={(e) => void handleCreate(e)}
        className="paper-card flex flex-col gap-3 rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] p-5"
      >
        <h2 className="inline-flex items-center gap-1.5 text-base font-extrabold text-[#2B241E]">
          <Package className="h-4 w-4 text-[#388660]" /> 新建可复用打包模板
        </h2>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          <input
            type="text"
            maxLength={60}
            value={titleZh}
            onChange={(e) => setTitleZh(e.target.value)}
            placeholder="模板名称，如：高铁长途包"
            className="rounded-xl border border-[#2B241E]/25 bg-[#FAF5EB] px-3 py-2 text-sm font-semibold sm:col-span-2"
          />
          <select
            aria-label="模板分类"
            value={category}
            onChange={(e) => setCategory(e.target.value as OutingCategory)}
            className="rounded-xl border border-[#2B241E]/25 bg-[#FAF5EB] px-3 py-2 text-sm font-semibold"
          >
            {CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {OUTING_CATEGORY_LABELS[cat]}
              </option>
            ))}
          </select>
        </div>
        <textarea
          rows={2}
          value={itemsText}
          onChange={(e) => setItemsText(e.target.value)}
          placeholder="每行一项物品，例如：&#10;耳机与安静绘本&#10;温水壶"
          className="rounded-xl border border-[#2B241E]/25 bg-[#FAF5EB] px-3 py-2 text-xs font-semibold"
        />
        {errorMsg && <p className="text-xs font-extrabold text-[#D96B43]">{errorMsg}</p>}
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-1 rounded-full border-2 border-[#2B241E] bg-[#388660] px-4 py-1.5 text-xs font-extrabold text-white disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" /> 保存模板
          </button>
        </div>
      </form>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {templates.map((tpl) => (
          <article
            key={tpl.id}
            className="paper-card flex flex-col gap-3 rounded-3xl border-2 border-[#2B241E]/15 bg-[#FFFDF8] p-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-extrabold text-[#2B241E]">{tpl.title_zh}</h3>
                <p className="text-xs font-bold text-[#68594B]">
                  {OUTING_CATEGORY_LABELS[tpl.category]} · {tpl.items.length} 项物品
                </p>
              </div>
              <button
                type="button"
                aria-label={`删除模板${tpl.title_zh}`}
                disabled={busy}
                onClick={() => onDelete(tpl.id)}
                className="rounded-lg border border-[#D96B43]/30 p-1.5 text-[#D96B43] disabled:opacity-40"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>

            <ul className="flex flex-wrap gap-1.5">
              {tpl.items.map((it) => (
                <li
                  key={it.id}
                  className="inline-flex items-center gap-1 rounded-full bg-[#FAF5EB] px-2.5 py-1 text-xs font-bold text-[#2B241E] ring-1 ring-[#2B241E]/10"
                >
                  {it.label_zh}
                  <button
                    type="button"
                    aria-label={`移除物品${it.label_zh}`}
                    disabled={busy}
                    onClick={() => handleRemoveItem(tpl, it.id)}
                    className="ml-0.5 text-[#9C441F] hover:text-[#D96B43]"
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>

            <div className="flex items-center gap-2 pt-1">
              <input
                type="text"
                maxLength={60}
                value={newItemByTpl[tpl.id] ?? ""}
                onChange={(e) =>
                  setNewItemByTpl((prev) => ({ ...prev, [tpl.id]: e.target.value }))
                }
                placeholder="+ 新增物品"
                className="min-w-0 flex-1 rounded-xl border border-[#2B241E]/20 bg-white px-2.5 py-1.5 text-xs font-semibold"
              />
              <button
                type="button"
                disabled={busy || !(newItemByTpl[tpl.id] ?? "").trim()}
                onClick={() => void handleAddItem(tpl)}
                className="rounded-xl bg-[#F6D58E] px-3 py-1.5 text-xs font-extrabold text-[#2B241E] disabled:opacity-45"
              >
                添加
              </button>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
