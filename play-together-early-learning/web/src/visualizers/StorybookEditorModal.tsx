import { ArrowDown, ArrowUp, Plus, Trash2, X } from "lucide-react";
import { type ReactElement, useState } from "react";
import type { StorybookPatchPayload } from "../services/storybookApi";
import type { IllustratedStorybook } from "../types/api";

interface EditablePage {
  origPageNumber: number;
  english_text: string;
  chinese_caption: string;
  highlightWordsText: string;
  parent_prompt_zh: string;
}

interface Props {
  book: IllustratedStorybook;
  onClose: () => void;
  onSave: (patch: StorybookPatchPayload) => Promise<void>;
}

export function StorybookEditorModal({ book, onClose, onSave }: Props): ReactElement {
  const [titleZh, setTitleZh] = useState(book.title_zh);
  const [titleEn, setTitleEn] = useState(book.title_en);
  const [pages, setPages] = useState<EditablePage[]>(() =>
    book.pages.map((p) => ({
      origPageNumber: p.page_number,
      english_text: p.english_text,
      chinese_caption: p.chinese_caption,
      highlightWordsText: p.highlight_words.join(", "),
      parent_prompt_zh: p.parent_prompt_zh ?? "",
    })),
  );
  const [deletedNums, setDeletedNums] = useState<number[]>([]);
  const [newPageZh, setNewPageZh] = useState("");
  const [newPageEn, setNewPageEn] = useState("");
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const movePage = (idx: number, delta: -1 | 1) => {
    const nextIdx = idx + delta;
    if (nextIdx < 0 || nextIdx >= pages.length) return;
    setPages((prev) => {
      const copy = [...prev];
      [copy[idx], copy[nextIdx]] = [copy[nextIdx], copy[idx]];
      return copy;
    });
  };

  const removePage = (origNum: number) => {
    if (pages.length <= 1) {
      setErrorMsg("绘本至少需要保留 1 页");
      return;
    }
    setDeletedNums((prev) => [...prev, origNum]);
    setPages((prev) => prev.filter((p) => p.origPageNumber !== origNum));
  };

  const updateField = (origNum: number, patch: Partial<EditablePage>) => {
    setPages((prev) =>
      prev.map((p) => (p.origPageNumber === origNum ? { ...p, ...patch } : p)),
    );
  };

  const handleSave = async () => {
    if (saving) return;
    if (!titleZh.trim() || !titleEn.trim()) {
      setErrorMsg("中英文书名不能为空");
      return;
    }
    setSaving(true);
    setErrorMsg("");
    try {
      const payload: StorybookPatchPayload = {
        title_zh: titleZh.trim(),
        title_en: titleEn.trim(),
        pages: pages.map((p) => ({
          page_number: p.origPageNumber,
          english_text: p.english_text.trim(),
          chinese_caption: p.chinese_caption.trim(),
          highlight_words: p.highlightWordsText
            .split(/[,，\s]+/)
            .map((w) => w.trim().toLowerCase())
            .filter(Boolean)
            .slice(0, 5),
          parent_prompt_zh: p.parent_prompt_zh.trim(),
        })),
        page_order: pages.map((p) => p.origPageNumber),
        ...(deletedNums.length > 0 ? { delete_page_numbers: deletedNums } : {}),
        ...(newPageZh.trim() && newPageEn.trim()
          ? {
              add_page: {
                chinese_caption: newPageZh.trim(),
                english_text: newPageEn.trim(),
                highlight_words: [],
              },
            }
          : {}),
      };
      if (Boolean(newPageZh.trim()) !== Boolean(newPageEn.trim())) {
        setErrorMsg("新增画页请同时填写中文与英文内容，或将两边清空。");
        setSaving(false);
        return;
      }
      await onSave(payload);
      onClose();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "保存修改失败");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="编辑绘本内容与页序"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1D1814]/75 p-4 backdrop-blur-xs"
    >
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col gap-4 overflow-y-auto rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] p-5 shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#2B241E]/10 pb-3">
          <h3 className="text-lg font-extrabold text-[#2B241E]">共创编辑绘本（书名 / 文案 / 页序 / 增删页）</h3>
          <button type="button" aria-label="关闭编辑" onClick={onClose} className="rounded-full p-2 hover:bg-[#FAF6EE]">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="text-xs font-bold text-[#68594B]">
            中文书名
            <input
              value={titleZh}
              onChange={(e) => setTitleZh(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#2B241E]/25 bg-white px-3 py-2 text-sm font-bold text-[#2B241E]"
            />
          </label>
          <label className="text-xs font-bold text-[#68594B]">
            英文书名
            <input
              value={titleEn}
              onChange={(e) => setTitleEn(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#2B241E]/25 bg-white px-3 py-2 text-sm font-bold text-[#2B241E]"
            />
          </label>
        </div>

        <div className="space-y-3">
          {pages.map((pg, idx) => (
            <div key={pg.origPageNumber} className="space-y-2 rounded-2xl border border-[#2B241E]/15 bg-[#FAF6EE] p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-[#2B241E]">
                  第 {idx + 1} 页（原第 {pg.origPageNumber} 页）
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label="上移"
                    disabled={idx === 0}
                    onClick={() => movePage(idx, -1)}
                    className="rounded-lg border bg-white p-1 disabled:opacity-35"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="下移"
                    disabled={idx === pages.length - 1}
                    onClick={() => movePage(idx, 1)}
                    className="rounded-lg border bg-white p-1 disabled:opacity-35"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="删除此页"
                    disabled={pages.length <= 1}
                    onClick={() => removePage(pg.origPageNumber)}
                    className="rounded-lg border bg-white p-1 text-[#D96B43] disabled:opacity-35"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <textarea
                rows={2}
                value={pg.chinese_caption}
                onChange={(e) => updateField(pg.origPageNumber, { chinese_caption: e.target.value })}
                placeholder="中文故事文案"
                className="w-full rounded-xl border border-[#2B241E]/20 bg-white px-3 py-1.5 text-xs font-semibold"
              />
              <textarea
                rows={2}
                value={pg.english_text}
                onChange={(e) => updateField(pg.origPageNumber, { english_text: e.target.value })}
                placeholder="English sentence"
                className="w-full rounded-xl border border-[#2B241E]/20 bg-white px-3 py-1.5 text-xs font-semibold"
              />
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input
                  value={pg.highlightWordsText}
                  onChange={(e) => updateField(pg.origPageNumber, { highlightWordsText: e.target.value })}
                  placeholder="高亮词（逗号分隔，如 moon, cake）"
                  className="rounded-xl border border-[#2B241E]/20 bg-white px-3 py-1.5 text-xs font-semibold"
                />
                <input
                  value={pg.parent_prompt_zh}
                  onChange={(e) => updateField(pg.origPageNumber, { parent_prompt_zh: e.target.value })}
                  placeholder="亲子共读小提问（可选）"
                  className="rounded-xl border border-[#2B241E]/20 bg-white px-3 py-1.5 text-xs font-semibold"
                />
              </div>
            </div>
          ))}
        </div>

        <div className="space-y-2 rounded-2xl border border-dashed border-[#388660]/45 bg-[#F4FBF7] p-3.5">
          <p className="inline-flex items-center gap-1 text-xs font-extrabold text-[#225C3E]">
            <Plus className="h-3.5 w-3.5" /> 追加一页（可选，留空则不新增）
          </p>
          <input
            value={newPageZh}
            onChange={(e) => setNewPageZh(e.target.value)}
            placeholder="新页中文文案"
            className="w-full rounded-xl border border-[#2B241E]/20 bg-white px-3 py-1.5 text-xs font-semibold"
          />
          <input
            value={newPageEn}
            onChange={(e) => setNewPageEn(e.target.value)}
            placeholder="New page English text"
            className="w-full rounded-xl border border-[#2B241E]/20 bg-white px-3 py-1.5 text-xs font-semibold"
          />
        </div>

        {errorMsg && <p role="alert" className="text-xs font-bold text-[#B84A24]">{errorMsg}</p>}

        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-full border border-[#2B241E]/25 bg-white px-5 py-2 text-xs font-bold">
            取消
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="rounded-full border-2 border-[#2B241E] bg-[#D96B43] px-6 py-2 text-xs font-extrabold text-white disabled:opacity-50"
          >
            {saving ? "保存中…" : "保存修改"}
          </button>
        </div>
      </div>
    </div>
  );
}
