import { Eye, Handshake, Sparkles } from "lucide-react";
import { type ReactElement, useEffect, useState } from "react";
import { speakText } from "../speech/speechBridge";
import type { MathVisualSpec } from "../types/api";
import { TokenIllustration } from "./SvgIcons";

interface Props {
  spec: MathVisualSpec;
  problemId: string;
  keepVisible?: boolean;
}

const DICE_SLOTS: Record<number, number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

export function NumberSenseVisualRenderer({ spec, problemId, keepVisible = false }: Props): ReactElement | null {
  const [flashVisible, setFlashVisible] = useState(true);
  const [paired, setPaired] = useState(false);
  const [frogPos, setFrogPos] = useState(spec.line_start ?? 0);

  useEffect(() => {
    setFlashVisible(true);
    setPaired(false);
    setFrogPos(spec.line_start ?? 0);
  }, [problemId, spec.line_start]);

  useEffect(() => {
    if (spec.kind !== "flash_dots" || !flashVisible) return;
    const t = window.setTimeout(() => setFlashVisible(false), spec.flash_ms ?? 1900);
    return () => window.clearTimeout(t);
  }, [spec.kind, spec.flash_ms, flashVisible, problemId]);

  if (spec.kind === "flash_dots") {
    const gA = spec.flash_group_a ?? Math.ceil(spec.primary_count / 2);
    const gB = Math.max(0, spec.primary_count - gA);
    const isDice = spec.flash_layout === "dice" && spec.primary_count <= 6;
    return (
      <div className="flex min-h-[150px] w-full max-w-md flex-col items-center justify-center gap-3 rounded-2xl border-2 border-[#2B241E]/20 bg-[#FFFDF8] p-4">
        {flashVisible || keepVisible ? (
          isDice ? (
            <div className="grid h-36 w-36 grid-cols-3 grid-rows-3 place-items-center rounded-2xl border-2 border-[#2B241E]/20 bg-[#FAF6EE] p-2.5">
              {Array.from({ length: 9 }, (_, i) => (
                <div key={i} className="flex items-center justify-center">
                  {(DICE_SLOTS[spec.primary_count] ?? []).includes(i) && (
                    <TokenIllustration iconKey={spec.icon_key} size={34} />
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-center gap-4">
              <div className="flex max-w-[150px] flex-wrap justify-center gap-1.5 rounded-2xl border border-dashed border-[#D96B43]/40 bg-[#FFF9EB] p-2.5">
                {Array.from({ length: gA }, (_, i) => (
                  <TokenIllustration key={`fa-${i}`} iconKey={spec.icon_key} size={38} />
                ))}
              </div>
              {gB > 0 && (
                <div className="flex max-w-[150px] flex-wrap justify-center gap-1.5 rounded-2xl border border-dashed border-[#2F72B0]/40 bg-[#F4F9FE] p-2.5">
                  {Array.from({ length: gB }, (_, i) => (
                    <TokenIllustration key={`fb-${i}`} iconKey="star_blue" size={38} />
                  ))}
                </div>
              )}
            </div>
          )
        ) : (
          <button
            type="button"
            onClick={() => setFlashVisible(true)}
            className="inline-flex items-center gap-2 rounded-full border-2 border-[#2B241E] bg-[#F6D58E] px-5 py-2 text-sm font-extrabold"
          >
            <Eye className="h-4 w-4" /> 再闪一次看看
          </button>
        )}
      </div>
    );
  }

  if (spec.kind === "plate_split") {
    return (
      <div className="grid w-full max-w-lg grid-cols-2 gap-4">
        <div className="flex flex-col items-center gap-2 rounded-2xl border-2 border-[#D96B43]/50 bg-[#FFF9F2] p-4">
          <span className="text-xs font-extrabold text-[#D96B43]">左盘：{spec.part_a} 个</span>
          <div className="flex flex-wrap justify-center gap-1.5">
            {Array.from({ length: spec.part_a }, (_, i) => (
              <TokenIllustration key={i} iconKey={spec.icon_key} size={36} />
            ))}
          </div>
        </div>
        <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[#2F72B0] bg-[#F4F9FE] p-4">
          <span className="text-xs font-extrabold text-[#2F72B0]">
            右盘放几个凑满 {spec.whole}？
          </span>
          <span className="text-4xl font-extrabold text-[#2F72B0]">?</span>
        </div>
      </div>
    );
  }

  if (spec.kind === "compare_diff") {
    return (
      <div className="flex w-full flex-col items-center gap-3">
        <div className="w-full overflow-x-auto">
          <div className="mx-auto flex w-fit flex-nowrap items-center gap-1.5 rounded-2xl bg-[#FAF6EE] p-3.5">
            {Array.from({ length: spec.left_count }, (_, idx) => {
              const isExtra = idx >= spec.right_count;
              return (
                <div key={idx} className="flex shrink-0 flex-col items-center gap-1">
                  <div
                    className={`flex h-11 w-11 items-center justify-center rounded-xl border ${
                      paired && isExtra
                        ? "border-[#D96B43] bg-[#FEF6E0]"
                        : "border-[#2B241E]/15 bg-white"
                    }`}
                  >
                    <TokenIllustration iconKey={spec.icon_key} size={34} />
                  </div>
                  <div className="h-4">
                    {paired && !isExtra && (
                      <div className="h-4 w-0.5 border-l-2 border-dashed border-[#388660]" />
                    )}
                    {paired && isExtra && (
                      <span className="text-[10px] font-extrabold text-[#D96B43]">多</span>
                    )}
                  </div>
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#2B241E]/15 bg-white/80">
                    {!isExtra && (
                      <TokenIllustration iconKey={spec.secondary_icon_key || "star_blue"} size={32} />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
        <button
          type="button"
          onClick={() => setPaired((p) => !p)}
          className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#2B241E] bg-[#F6D58E] px-4 py-1.5 text-xs font-extrabold"
        >
          <Handshake className="h-4 w-4" />
          {paired ? "收起配对线" : "手拉手配对看多出几个"}
        </button>
      </div>
    );
  }

  if (spec.kind === "number_line") {
    const maxV = spec.line_max ?? 10;
    const ticks = Array.from({ length: maxV + 1 }, (_, i) => i);
    return (
      <div className="flex w-full max-w-xl flex-col items-center gap-3 rounded-2xl border-2 border-[#2B241E]/15 bg-[#FFFDF8] p-4">
        <div className="w-full overflow-x-auto pb-1 pt-10">
          <div className={`relative mx-auto px-3 ${maxV > 10 ? "min-w-[600px]" : "min-w-[440px]"}`}>
            <div
              className="pointer-events-none absolute -top-9 -translate-x-1/2 transition-all duration-200"
              style={{ left: `calc(12px + (100% - 24px) * ${frogPos / maxV})` }}
            >
              <TokenIllustration iconKey="frog" size={38} />
            </div>
            <div className="h-1.5 w-full rounded-full bg-[#2B241E]/20" />
            <div className="-mt-2.5 flex justify-between">
              {ticks.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => {
                    setFrogPos(t);
                    void speakText(String(t), "zh-CN");
                  }}
                  className="flex flex-col items-center gap-1"
                >
                  <span
                    className={`h-3.5 w-3.5 rounded-full border-2 ${
                      t === frogPos
                        ? "scale-125 border-[#2B241E] bg-[#388660]"
                        : t === spec.line_start
                          ? "border-[#2B241E] bg-[#F6D58E]"
                          : "border-[#2B241E]/35 bg-white"
                    }`}
                  />
                  <span className="text-[11px] font-extrabold text-[#2B241E]">{t}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
        <span className="text-xs font-bold text-[#68594B]">
          点一点数轴上的圆点帮小青蛙跳步，停好后再点下方数字作答（当前停在 {frogPos}）
        </span>
      </div>
    );
  }

  if (spec.kind === "mini_shop") {
    return (
      <div className="flex flex-wrap items-center justify-center gap-5 rounded-2xl border-2 border-[#2B241E]/20 bg-[#FFFDF8] px-6 py-4">
        <TokenIllustration iconKey={spec.icon_key} size={74} />
        <div className="space-y-1 text-left">
          <div className="inline-flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#D89216]" />
            <span className="text-lg font-extrabold text-[#2B241E]">{spec.shop_item_name_zh}</span>
            <span className="rounded-full bg-[#D96B43] px-3 py-0.5 text-sm font-extrabold text-white">
              ¥ {spec.shop_price} 元
            </span>
          </div>
          <p className="text-xs font-bold text-[#68594B]">
            {spec.shop_mode === "make_change"
              ? `付出 1 张 10 元纸币，点下方数字选出应找回几元！`
              : `在下方数字键盘选出需要支付的元数！`}
          </p>
        </div>
      </div>
    );
  }

  return null;
}
