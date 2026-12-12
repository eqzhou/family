import { Volume2 } from "lucide-react";
import type { ReactElement } from "react";
import type { BedtimePlaylistItem } from "../types/api";

interface Props {
  items: BedtimePlaylistItem[];
  activeIdx: number;
  lullabyHintZh: string;
  onSelectItem: (idx: number) => void;
}

export function BedtimePlaylistSection({
  items,
  activeIdx,
  lullabyHintZh,
  onSelectItem,
}: Props): ReactElement {
  return (
    <section className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <h3 className="text-sm font-extrabold text-[#D9D2C5]">
          今晚连播片单（{items.length} 个故事）
        </h3>
        <span className="text-xs font-medium text-[#9F9BB2]">{lullabyHintZh}</span>
      </div>

      {items.length === 0 ? (
        <p className="rounded-2xl border border-white/10 bg-[#1B1F31] p-5 text-center text-sm font-semibold text-[#B8B4C9]">
          书架还没有睡前故事，在上方选一位晚安小伙伴生成第一集吧！
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {items.map((item, idx) => {
            const active = idx === activeIdx;
            return (
              <button
                key={item.book.id}
                type="button"
                onClick={() => onSelectItem(idx)}
                className={`flex items-center justify-between gap-3 rounded-2xl border p-3.5 text-left transition ${
                  active ? "border-[#F4C97A] bg-[#242942]" : "border-white/10 bg-[#1B1F31] hover:border-[#F4C97A]/40"
                }`}
              >
                <div className="min-w-0 flex-1">
                  <span className="text-[10px] font-bold text-[#F4C97A]">{item.series_badge_zh}</span>
                  <p className="truncate text-sm font-extrabold text-[#F9EEDB]">《{item.book.title_zh}》</p>
                  <p className="mt-0.5 text-[11px] font-medium text-[#9F9BB2]">
                    {item.page_count} 页 · 约 {Math.max(1, Math.round(item.estimated_seconds / 60))} 分钟
                  </p>
                </div>
                <Volume2 className={`h-4 w-4 shrink-0 ${active ? "text-[#F4C97A]" : "text-[#7D7B91]"}`} />
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
