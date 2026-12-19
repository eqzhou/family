import type { ReactElement } from "react";
import type { PrintableEnglishMatchDTO } from "../../types/api";
import { TokenIllustration } from "../SvgIcons";

interface Props {
  matchPairs: PrintableEnglishMatchDTO;
}

export function PrintableEnglishMatch({ matchPairs }: Props): ReactElement {
  const { left_items: leftItems, right_items: rightItems } = matchPairs;
  return (
    <div className="worksheet-question rounded-xl border border-[#2B241E]/50 bg-white p-4">
      <p className="mb-3 text-xs font-bold text-[#68594B]">
        请把左边的图片圆点 ● 和右边对应的英文单词圆点 ● 用彩笔连起来！
      </p>
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-y-4 gap-x-2">
        {leftItems.map((left, idx) => {
          const right = rightItems[idx];
          return (
            <div key={`row-${left.id}`} className="contents">
              <div className="flex items-center justify-between gap-2 rounded-xl border border-[#2B241E]/30 bg-[#FAF6EE]/60 px-3 py-2">
                <div className="flex items-center gap-2.5">
                  <span className="text-xs font-extrabold text-[#68594B]">{idx + 1}.</span>
                  <TokenIllustration iconKey={left.icon_key} size={46} tintHex={left.color_hex} />
                </div>
                <span className="h-3.5 w-3.5 shrink-0 rounded-full border-2 border-[#2B241E] bg-white" />
              </div>

              <div className="w-10 border-b border-dotted border-transparent sm:w-20" aria-hidden="true" />

              {right ? (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-[#2B241E]/30 bg-white px-3 py-3">
                  <span className="h-3.5 w-3.5 shrink-0 rounded-full border-2 border-[#2B241E] bg-white" />
                  <div className="flex flex-1 flex-col items-end">
                    <span className="text-lg font-extrabold tracking-wide text-[#111111]">
                      {right.code}. {right.word}
                    </span>
                    <span className="text-[11px] font-semibold text-[#68594B]">
                      {right.phonics_sound}
                    </span>
                  </div>
                </div>
              ) : (
                <div />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
