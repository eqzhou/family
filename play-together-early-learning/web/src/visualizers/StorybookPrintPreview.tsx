import { type ReactElement } from "react";
import { createPortal } from "react-dom";
import type { IllustratedStorybook } from "../types/api";
import "../styles/print.css";

export function StorybookPrintPreview({ book, onClose }: { book: IllustratedStorybook; onClose: () => void }): ReactElement {
  return createPortal(<section role="dialog" aria-modal="true" aria-label="绘本 A4 打印预览" className="storybook-print-preview fixed inset-0 z-50 overflow-auto bg-[#FAF5EB] p-6">
    <div className="no-print mx-auto mb-4 flex max-w-3xl flex-wrap gap-3">
      <button type="button" onClick={onClose} autoFocus className="rounded-xl border bg-white px-4 py-2 font-bold">关闭预览</button>
      <button type="button" onClick={() => window.print()} className="rounded-xl bg-[#388660] px-4 py-2 font-bold text-white">打印整本 / 导出 PDF</button>
      <p className="w-full text-sm">每页单独排版为 A4，打印时会隐藏操作按钮。</p>
    </div>
    <div className="mx-auto max-w-3xl">
      {book.pages.map((page) => <article key={page.page_number} className="storybook-print-page mb-6 rounded-xl bg-white p-8 text-[#111]">
        <header className="mb-3 border-b pb-2"><h1 className="text-xl font-bold">{book.title_zh}</h1><p>{book.title_en} · 第 {page.page_number} 页</p></header>
        {page.image_url ? <img src={page.image_url} alt={page.english_text} className="mx-auto aspect-square w-full max-w-lg object-contain" /> : <p className="py-12 text-center">本页插画待补画</p>}
        <p className="mt-5 text-xl font-bold">{page.english_text}</p>
        <p className="mt-3 text-lg">{page.chinese_caption}</p>
      </article>)}
    </div>
  </section>, document.body);
}
