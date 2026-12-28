import { CheckCircle2, Moon, Search, Sparkles, Star } from "lucide-react";
import { type ReactElement, useState } from "react";
import type { IllustratedStorybook } from "../types/api";
import { ConfirmDeleteButton } from "./ConfirmDeleteButton";

interface Props {
  illustratedBooks: IllustratedStorybook[];
  bedtimeBooks: IllustratedStorybook[];
  activeBookId: string | null;
  finishedIds?: string[];
  onSelectBook: (book: IllustratedStorybook) => void;
  onToggleFavorite?: (book: IllustratedStorybook) => void;
  onOpenBedtime?: (bookId: string) => void;
  onCreateNew: () => void;
  onDeleteBook: (bookId: string) => void;
}

export function StorybookShelfGrid({
  illustratedBooks,
  bedtimeBooks,
  activeBookId,
  finishedIds = [],
  onSelectBook,
  onToggleFavorite,
  onOpenBedtime,
  onCreateNew,
  onDeleteBook,
}: Props): ReactElement {
  const [selectedTab, setShelfTab] = useState<"storybook" | "bedtime">("storybook");
  const shelfTab = onOpenBedtime ? selectedTab : "storybook";
  const [query, setQuery] = useState("");
  const [favOnly, setFavOnly] = useState(false);

  const normalizedQuery = query.trim().toLowerCase();
  const filteredBooks = illustratedBooks
    .filter((bk) => {
      if (favOnly && !bk.is_favorite) return false;
      if (!normalizedQuery) return true;
      return (
        bk.title_zh.toLowerCase().includes(normalizedQuery) ||
        bk.title_en.toLowerCase().includes(normalizedQuery) ||
        bk.protagonist.toLowerCase().includes(normalizedQuery)
      );
    })
    .sort((a, b) => Number(Boolean(b.is_favorite)) - Number(Boolean(a.is_favorite)));

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <Sparkles className="h-5 w-5 text-[#D89216]" />
          <div className="flex rounded-2xl border border-[#2B241E]/20 bg-[#FAF6EE] p-1 text-xs font-extrabold">
            <button
              type="button"
              aria-pressed={shelfTab === "storybook"}
              onClick={() => setShelfTab("storybook")}
              className={`rounded-xl px-3 py-1.5 transition ${
                shelfTab === "storybook" ? "bg-[#F6D58E] text-[#2B241E]" : "text-[#68594B]"
              }`}
            >
              原创绘本 ({illustratedBooks.length})
            </button>
            {onOpenBedtime && (
              <button
                type="button"
                aria-pressed={shelfTab === "bedtime"}
                onClick={() => setShelfTab("bedtime")}
                className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 transition ${
                  shelfTab === "bedtime" ? "bg-[#242942] text-[#F4C97A]" : "text-[#68594B]"
                }`}
              >
                <Moon className="h-3.5 w-3.5" /> 晚安连载 ({bedtimeBooks.length})
              </button>
            )}
          </div>
        </div>
        <button type="button" onClick={onCreateNew} className="text-sm font-extrabold text-[#D96B43] hover:underline">
          + 再编一本新故事
        </button>
      </div>

      {shelfTab === "storybook" && illustratedBooks.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#68594B]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜书名、英文标题或主角…"
              className="w-full rounded-full border border-[#2B241E]/20 bg-[#FFFDF8] py-1.5 pl-8 pr-3 text-xs font-semibold"
            />
          </div>
          <button
            type="button"
            aria-pressed={favOnly}
            onClick={() => setFavOnly((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-extrabold ${
              favOnly ? "border-[#D89216] bg-[#FEF6E0] text-[#7D520A]" : "border-[#2B241E]/20 bg-white text-[#68594B]"
            }`}
          >
            <Star className={`h-3.5 w-3.5 ${favOnly ? "fill-[#D89216]" : ""}`} /> 只看收藏
          </button>
        </div>
      )}

      {shelfTab === "storybook" ? (
        filteredBooks.length === 0 ? (
          <p className="rounded-3xl border border-dashed border-[#2B241E]/25 bg-[#FFFDF8] p-8 text-center text-sm font-bold text-[#68594B]">
            {illustratedBooks.length === 0
              ? "还没有原创绘本，点右上角「再编一本新故事」开始创作吧！"
              : "没有匹配的绘本，换个关键词或取消「只看收藏」试试。"}
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 md:grid-cols-3">
            {filteredBooks.map((bk) => {
              const cover = bk.pages[0]?.image_url;
              const missingPages = bk.pages.filter((page) => !page.image_url).length;
              const isSelected = activeBookId === bk.id;
              const isRead = Boolean(bk.is_read || finishedIds.includes(bk.id));
              return (
                <div
                  key={bk.id}
                  className={`flex flex-col justify-between gap-3 rounded-3xl border-2 p-4 transition ${
                    isSelected ? "border-[#D96B43] bg-[#FFF9EB]" : "border-[#2B241E] bg-[#FFFDF8]"
                  }`}
                >
                  <div className="relative">
                    <button type="button" onClick={() => onSelectBook(bk)} className="flex w-full flex-col gap-2.5 text-left">
                      <span key={cover ?? "empty"} className="contents">
                        {cover ? (
                          <img
                            src={cover}
                            alt={bk.title_zh}
                            loading="lazy"
                            decoding="async"
                            onError={(e) => {
                              e.currentTarget.style.display = "none";
                              const fallback = e.currentTarget.nextElementSibling as HTMLElement | null;
                              if (fallback) fallback.style.display = "flex";
                            }}
                            className="aspect-square w-full rounded-2xl border border-[#2B241E]/15 object-cover"
                          />
                        ) : null}
                        <span
                          style={{ display: cover ? "none" : "flex" }}
                          className="aspect-square w-full items-center justify-center rounded-2xl bg-[#FAF6EE] text-xs font-extrabold text-[#68594B]"
                        >
                          {bk.status === "illustrating" ? "正在绘制封面…" : "封面待补画"}
                        </span>
                      </span>
                      <div>
                        <h3 className="font-extrabold text-[#2B241E]">
                          {bk.title_zh}
                          {(bk.episode_number ?? 1) > 1 && (
                            <span className="ml-1 text-[10px] font-extrabold text-[#D96B43]">
                              第{bk.episode_number}集
                            </span>
                          )}
                        </h3>
                        <p className="text-xs font-semibold text-[#68594B]">{bk.title_en}</p>
                      </div>
                    </button>
                    {onToggleFavorite && (
                      <button
                        type="button"
                        aria-label={bk.is_favorite ? "取消收藏" : "置顶收藏"}
                        onClick={() => onToggleFavorite(bk)}
                        className="absolute right-2 top-2 rounded-full border border-[#2B241E]/20 bg-white/92 p-1.5 shadow-xs"
                      >
                        <Star
                          className={`h-3.5 w-3.5 ${
                            bk.is_favorite ? "fill-[#D89216] text-[#D89216]" : "text-[#68594B]"
                          }`}
                        />
                      </button>
                    )}
                    {isRead && (
                      <span className="pointer-events-none absolute left-2 top-2 inline-flex items-center gap-0.5 rounded-full bg-[#EBF7F0]/95 px-2 py-0.5 text-[10px] font-extrabold text-[#225C3E]">
                        <CheckCircle2 className="h-3 w-3" /> 已读
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between border-t border-[#2B241E]/10 pt-2 text-xs font-bold text-[#68594B]">
                    <span>
                      共 {bk.pages.length} 页
                      {bk.status === "illustrating"
                        ? ` · 已画 ${bk.pages.length - missingPages} 页`
                        : missingPages > 0 && ` · ${missingPages} 页待补画`}
                    </span>
                    <ConfirmDeleteButton ariaLabel="删除绘本" onConfirmDelete={() => onDeleteBook(bk.id)} />
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : bedtimeBooks.length === 0 ? (
        <p className="rounded-3xl border border-dashed border-[#4C368A]/30 bg-[#F7F4FE] p-8 text-center text-sm font-bold text-[#4C368A]">
          还没有晚安连载故事，可以去「故事窝·晚安伴睡」定制今晚新番～
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3">
          {bedtimeBooks.map((bk) => (
            <div key={bk.id} className="flex flex-col justify-between gap-3 rounded-3xl border-2 border-[#323A5C] bg-[#1B1F31] p-4 text-[#F5EAD6]">
              <div className="flex flex-col gap-2">
                <span className="inline-flex w-fit items-center gap-1 rounded-full bg-[#F4C97A]/15 px-2.5 py-0.5 text-[11px] font-bold text-[#F4C97A]">
                  <Moon className="h-3 w-3" /> 晚安伴睡文字故事
                </span>
                <h3 className="font-extrabold text-[#F9EEDB]">《{bk.title_zh}》</h3>
                <p className="text-xs font-semibold text-[#B8B4C9]">{bk.title_en}</p>
              </div>
              <div className="flex items-center justify-between border-t border-white/10 pt-2.5 text-xs">
                <button
                  type="button"
                  onClick={() => (onOpenBedtime ? onOpenBedtime(bk.id) : onSelectBook(bk))}
                  className="rounded-full bg-[#F4C97A] px-3 py-1 font-extrabold text-[#181A24]"
                >
                  去故事窝听晚安 →
                </button>
                <ConfirmDeleteButton ariaLabel="删除晚安故事" onConfirmDelete={() => onDeleteBook(bk.id)} />
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
