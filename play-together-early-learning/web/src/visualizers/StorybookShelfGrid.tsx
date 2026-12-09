import { Sparkles } from "lucide-react";
import type { ReactElement } from "react";
import type { IllustratedStorybook } from "../types/api";
import { ConfirmDeleteButton } from "./ConfirmDeleteButton";

interface Props {
  shelf: IllustratedStorybook[];
  activeBookId: string | null;
  onSelectBook: (book: IllustratedStorybook) => void;
  onCreateNew: () => void;
  onDeleteBook: (bookId: string) => void;
}

export function StorybookShelfGrid({
  shelf,
  activeBookId,
  onSelectBook,
  onCreateNew,
  onDeleteBook,
}: Props): ReactElement {
  return (
    <section className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-[#D89216]" />
          <h2 className="text-xl font-extrabold text-[#2B241E]">
            家庭短篇绘本书架（共 {shelf.length} 本）
          </h2>
        </div>
        <button
          type="button"
          onClick={onCreateNew}
          className="text-sm font-extrabold text-[#D96B43] hover:underline"
        >
          + 再编一本新故事
        </button>
      </div>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 md:grid-cols-3">
        {shelf.map((bk) => {
          const cover = bk.pages[0]?.image_url;
          const missingPages = bk.pages.filter((page) => !page.image_url).length;
          const isSelected = activeBookId === bk.id;
          return (
            <div
              key={bk.id}
              className={`flex flex-col justify-between gap-3 rounded-3xl border-2 p-4 transition ${
                isSelected ? "border-[#D96B43] bg-[#FFF9EB]" : "border-[#2B241E] bg-[#FFFDF8]"
              }`}
            >
              <button
                type="button"
                onClick={() => onSelectBook(bk)}
                className="flex flex-col gap-2.5 text-left"
              >
                {cover ? (
                  <img
                    src={cover}
                    alt={bk.title_zh}
                    loading="lazy"
                    decoding="async"
                    className="aspect-square w-full rounded-2xl border border-[#2B241E]/15 object-cover"
                  />
                ) : (
                  <div className="flex aspect-square w-full items-center justify-center rounded-2xl bg-[#FAF6EE] text-xs font-extrabold text-[#68594B]">
                    {bk.status === "illustrating" ? "正在绘制封面…" : "封面待补画"}
                  </div>
                )}
                <div>
                  <h3 className="font-extrabold text-[#2B241E]">{bk.title_zh}</h3>
                  <p className="text-xs font-semibold text-[#68594B]">{bk.title_en}</p>
                </div>
              </button>
              <div className="flex items-center justify-between border-t border-[#2B241E]/10 pt-2 text-xs font-bold text-[#68594B]">
                <span>
                  共 {bk.pages.length} 页
                  {bk.status === "illustrating" ? ` · 已画 ${bk.pages.length - missingPages} 页` : missingPages > 0 && ` · ${missingPages} 页待补画`}
                </span>
                <ConfirmDeleteButton
                  ariaLabel="删除绘本"
                  onConfirmDelete={() => onDeleteBook(bk.id)}
                />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
