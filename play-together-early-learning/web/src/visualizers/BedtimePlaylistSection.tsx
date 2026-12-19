import { ArrowDown, ArrowUp, Repeat, Volume2 } from "lucide-react";
import type { ReactElement } from "react";
import type { BedtimePlaylistItem } from "../types/api";
import { ConfirmDeleteButton } from "./ConfirmDeleteButton";

interface Props {
  items: BedtimePlaylistItem[];
  activeBookId: string | null;
  filterMode: "all" | "bedtime_only";
  repeatSingle: boolean;
  lullabyHintZh: string;
  onChangeFilter: (mode: "all" | "bedtime_only") => void;
  onToggleRepeat: () => void;
  onSelectItem: (bookId: string) => void;
  onMoveItem: (bookId: string, delta: -1 | 1) => void;
  onDeleteItem: (bookId: string) => void;
}

export function BedtimePlaylistSection({
  items,
  activeBookId,
  filterMode,
  repeatSingle,
  lullabyHintZh,
  onChangeFilter,
  onToggleRepeat,
  onSelectItem,
  onMoveItem,
  onDeleteItem,
}: Props): ReactElement {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-sm font-extrabold text-[#D9D2C5]">
            今晚连播片单（{items.length} 个故事）
          </h3>
          <div className="flex rounded-full border border-white/15 bg-[#141724] p-0.5 text-[11px] font-bold">
            <button
              type="button"
              aria-pressed={filterMode === "bedtime_only"}
              onClick={() => onChangeFilter("bedtime_only")}
              className={`rounded-full px-2.5 py-0.5 ${
                filterMode === "bedtime_only" ? "bg-[#F4C97A] text-[#181A24]" : "text-[#9F9BB2]"
              }`}
            >
              仅晚安番
            </button>
            <button
              type="button"
              aria-pressed={filterMode === "all"}
              onClick={() => onChangeFilter("all")}
              className={`rounded-full px-2.5 py-0.5 ${
                filterMode === "all" ? "bg-[#F4C97A] text-[#181A24]" : "text-[#9F9BB2]"
              }`}
            >
              全部故事
            </button>
          </div>
          <button
            type="button"
            aria-pressed={repeatSingle}
            onClick={onToggleRepeat}
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
              repeatSingle
                ? "border-[#F4C97A] bg-[#323A5C] text-[#F4C97A]"
                : "border-white/15 bg-[#141724] text-[#9F9BB2]"
            }`}
          >
            <Repeat className="h-3 w-3" /> 单集循环
          </button>
        </div>
        <span className="text-xs font-medium text-[#9F9BB2]">{lullabyHintZh}</span>
      </div>

      {items.length === 0 ? (
        <p className="rounded-2xl border border-white/10 bg-[#1B1F31] p-5 text-center text-sm font-semibold text-[#B8B4C9]">
          当前筛选下还没有故事，切换「全部故事」或在上方生成第一集吧！
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {items.map((item, idx) => {
            const active = item.book.id === activeBookId;
            return (
              <div
                key={item.book.id}
                className={`flex items-center justify-between gap-2 rounded-2xl border p-3.5 transition ${
                  active ? "border-[#F4C97A] bg-[#242942]" : "border-white/10 bg-[#1B1F31]"
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectItem(item.book.id)}
                  className="min-w-0 flex-1 text-left"
                >
                  <span className="text-[10px] font-bold text-[#F4C97A]">{item.series_badge_zh}</span>
                  <p className="truncate text-sm font-extrabold text-[#F9EEDB]">
                    《{item.book.title_zh}》
                  </p>
                  <p className="mt-0.5 text-[11px] font-medium text-[#9F9BB2]">
                    {item.page_count} 页 · 约 {Math.max(1, Math.round(item.estimated_seconds / 60))} 分钟
                  </p>
                </button>
                <div className="flex shrink-0 items-center gap-1">
                  <Volume2 className={`mr-1 h-4 w-4 ${active ? "text-[#F4C97A]" : "text-[#7D7B91]"}`} />
                  <button
                    type="button"
                    aria-label="上移队列"
                    disabled={idx === 0}
                    onClick={() => onMoveItem(item.book.id, -1)}
                    className="rounded-lg border border-white/10 p-1 text-[#C8C3D4] disabled:opacity-25"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="下移队列"
                    disabled={idx === items.length - 1}
                    onClick={() => onMoveItem(item.book.id, 1)}
                    className="rounded-lg border border-white/10 p-1 text-[#C8C3D4] disabled:opacity-25"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <ConfirmDeleteButton
                    ariaLabel="删除晚安故事"
                    onConfirmDelete={() => onDeleteItem(item.book.id)}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
