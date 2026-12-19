import { Printer } from "lucide-react";
import type { ReactElement } from "react";
import { createPortal } from "react-dom";
import type { OutingPlan } from "../../types/outing";
import "../../styles/print.css";

interface Props {
  plan: OutingPlan;
  onClose: () => void;
}

export function OutingBingoPrint({ plan, onClose }: Props): ReactElement {
  return createPortal(
    <section
      role="dialog"
      aria-modal="true"
      aria-label="零屏寻宝 BINGO A4 打印预览"
      className="outing-print-preview fixed inset-0 z-50 overflow-auto bg-[#FAF5EB] p-6"
    >
      <div className="no-print mx-auto mb-5 flex max-w-3xl flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#2B241E]/20 bg-white p-4">
        <div>
          <p className="text-sm font-extrabold text-[#2B241E]">
            零屏幕户外研学寻宝 BINGO 打印卡
          </p>
          <p className="text-xs font-semibold text-[#68594B]">
            打印后带上彩笔或贴纸，出门全程不看手机也能玩出观察力与双语感！
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            autoFocus
            onClick={onClose}
            className="rounded-xl border border-[#2B241E]/25 bg-white px-4 py-2 text-sm font-bold text-[#2B241E]"
          >
            关闭预览
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#388660] px-4 py-2 text-sm font-bold text-white"
          >
            <Printer className="h-4 w-4" /> 打印 A4 寻宝卡
          </button>
        </div>
      </div>

      <article className="outing-print-card mx-auto flex max-w-3xl flex-col gap-5 rounded-3xl border-2 border-[#2B241E] bg-white p-8 text-[#111]">
        <header className="flex flex-wrap items-end justify-between gap-2 border-b-2 border-[#2B241E] pb-4">
          <div>
            <p className="text-xs font-extrabold tracking-wide text-[#388660]">
              周末亲子 · 零屏幕户外研学卡
            </p>
            <h1 className="mt-1 text-2xl font-extrabold">{plan.title_zh}</h1>
            <p className="mt-1 text-xs font-semibold text-[#43372C]">
              日期：{plan.planned_date}
              {plan.place_name_zh ? ` · 地点：${plan.place_name_zh}` : ""}
            </p>
          </div>
          <div className="text-right text-xs font-bold text-[#43372C]">
            <p>小小探险家：____________</p>
            <p className="mt-1">完成打卡：____ / {plan.bingo_items.length}</p>
          </div>
        </header>

        <div className="grid grid-cols-2 gap-4">
          {plan.bingo_items.map((item, idx) => (
            <div
              key={item.id}
              className="flex flex-col justify-between gap-2 rounded-2xl border-2 border-[#2B241E] p-4"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="rounded-full border border-[#2B241E]/40 px-2 py-0.5 text-[11px] font-extrabold">
                  #{idx + 1} · {item.skill_tag}
                </span>
                <span
                  aria-hidden="true"
                  className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-2 border-[#2B241E] text-xs font-extrabold"
                >
                  {item.done ? "✓" : ""}
                </span>
              </div>
              <p className="text-sm font-extrabold leading-snug">{item.task_zh}</p>
              {item.hint_zh && (
                <p className="text-xs font-medium leading-relaxed text-[#43372C]">
                  小提示：{item.hint_zh}
                </p>
              )}
              <p className="mt-1 border-t border-dashed border-[#2B241E]/30 pt-1.5 text-[11px] font-semibold text-[#68594B]">
                发现记号 / 画一笔：
              </p>
            </div>
          ))}
        </div>

        <footer className="mt-2 grid grid-cols-1 gap-3 border-t-2 border-dashed border-[#2B241E]/40 pt-4 text-xs font-bold">
          <p>今天最开心的一句话 / 新发现：________________________________________________</p>
          <p>下次还想来探索什么：__________________________________________________________</p>
          {plan.packing_items.length > 0 && (
            <p className="text-[11px] font-semibold text-[#43372C]">
              行前必带快核：{plan.packing_items.filter((p) => p.essential).map((p) => p.label_zh).join(" · ")}
            </p>
          )}
        </footer>
      </article>
    </section>,
    document.body,
  );
}
