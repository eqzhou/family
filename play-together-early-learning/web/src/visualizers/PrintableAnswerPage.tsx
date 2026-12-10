import type { ReactElement } from "react";
import type { PrintableAnswerItem } from "../types/api";

export function PrintableAnswerPage({ answers }: { answers: PrintableAnswerItem[] }): ReactElement {
  return <section className="worksheet-answers mt-8 border-t-2 border-dashed pt-6">
    <h2 className="text-xl font-extrabold">家长参考答案页</h2>
    <p className="mb-5 mt-2 text-sm">请家长单独保管；先鼓励孩子自己尝试，再用提示引导。</p>
    {(["math", "english"] as const).map((section) => {
      const items = answers.filter((item) => item.section === section);
      return items.length > 0 && <div key={section} className="mb-5">
        <h3 className="mb-2 font-extrabold">{section === "math" ? "数学" : "英语"}</h3>
        <ol className="flex flex-col gap-3">{items.map((item) => <li key={`${section}-${item.index}`} className="worksheet-question rounded-xl border p-3">
          <p className="font-bold">{item.index}. {item.label} → {item.answer}</p>
          {item.hint_zh && <p className="mt-1 text-sm">引导提示：{item.hint_zh}</p>}
        </li>)}</ol>
      </div>;
    })}
  </section>;
}
