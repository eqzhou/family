import type { ReactElement } from "react";
import type { PrintableAnswerItem, PrintableEnglishMatchDTO } from "../types/api";

interface Props {
  answers: PrintableAnswerItem[];
  matchPairs?: PrintableEnglishMatchDTO | null;
}

const SECTION_LABELS: Record<"math" | "english" | "spatial", string> = {
  math: "数学",
  english: "英语连线与词义",
  spatial: "空间与拼读",
};

export function PrintableAnswerPage({ answers, matchPairs }: Props): ReactElement {
  return (
    <section className="worksheet-answers mt-8 border-t-2 border-dashed pt-6">
      <h2 className="text-xl font-extrabold">家长参考答案页</h2>
      <p className="mb-5 mt-2 text-sm">请家长单独保管；先鼓励孩子自己尝试，再用提示引导。</p>

      {matchPairs && matchPairs.answer_pairs.length > 0 && (
        <div className="worksheet-question mb-5 rounded-xl border border-[#2B241E]/35 bg-[#FAF6EE] p-3">
          <h3 className="mb-1.5 text-sm font-extrabold">英语图片连线对照</h3>
          <p className="flex flex-wrap gap-3 text-sm font-bold">
            {matchPairs.answer_pairs.map((pair) => (
              <span key={pair.word_id} className="rounded bg-white px-2.5 py-1 border border-[#2B241E]/20">
                {pair.left_index} → {pair.right_code}（{pair.word}）
              </span>
            ))}
          </p>
        </div>
      )}

      {(["math", "english", "spatial"] as const).map((section) => {
        const items = answers.filter((item) => item.section === section);
        return (
          items.length > 0 && (
            <div key={section} className="mb-5">
              <h3 className="mb-2 font-extrabold">{SECTION_LABELS[section]}</h3>
              <ol className="flex flex-col gap-2.5">
                {items.map((item) => (
                  <li key={`${section}-${item.index}`} className="worksheet-question rounded-xl border p-3">
                    <p className="font-bold">
                      {item.index}. {item.label} → {item.answer}
                    </p>
                    {item.hint_zh && <p className="mt-1 text-sm">引导提示：{item.hint_zh}</p>}
                  </li>
                ))}
              </ol>
            </div>
          )
        );
      })}
    </section>
  );
}
