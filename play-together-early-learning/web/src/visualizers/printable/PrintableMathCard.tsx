import type { ReactElement } from "react";
import type { PrintableMathItem } from "../../types/api";
import { TokenIllustration } from "../SvgIcons";
import {
  renderBalanceSvg,
  renderNumberBondSvg,
  renderNumberLineSvg,
  renderTenFrameBoxes,
} from "./PrintableMathSvgs";

function asNum(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}
function asStr(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}
function asStrList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
}
function asNumList(value: unknown): number[] {
  return Array.isArray(value) ? value.filter((v): v is number => typeof v === "number") : [];
}

export function PrintableMathCard({ item, index }: { item: PrintableMathItem; index: number }): ReactElement {
  const payload = item.visual_payload ?? {};
  const kind = item.print_kind ?? "count";

  let visual: ReactElement;
  if (kind === "ten_frame") {
    visual = renderTenFrameBoxes(
      asNum(payload.frame_cells, item.count_a + item.count_b > 10 ? 20 : 10),
      asNum(payload.primary_count, item.count_a),
      asNum(payload.secondary_count, item.count_b),
      asNum(payload.cross_out_count, 0),
      asStr(payload.icon_key, item.icon_key),
      asStr(payload.secondary_icon_key, "star"),
    );
  } else if (kind === "bond") {
    visual = renderNumberBondSvg(asNum(payload.whole, item.count_a), asNum(payload.part_a, item.count_b));
  } else if (kind === "number_line") {
    visual = renderNumberLineSvg(
      asNum(payload.line_max, 10),
      asNum(payload.start_tick, item.count_a),
      asNum(payload.delta, item.count_b),
      asStr(payload.direction, "right"),
      asStr(payload.question_kind, ""),
      asNum(payload.target_tick, item.count_a),
      asNum(payload.delta_2, 0),
    );
  } else if (kind === "balance") {
    visual = renderBalanceSvg(
      asNum(payload.left_total, item.count_a),
      asNum(payload.right_known, item.count_b),
      asNum(payload.substitute_ratio, 0),
      asNum(payload.substitute_left_count, 0),
      asStr(payload.icon_key, item.icon_key),
      asStr(payload.secondary_icon_key, "star"),
    );
  } else if (kind === "compare_lr") {
    const leftCount = asNum(payload.left_count, item.count_a);
    const rightCount = asNum(payload.right_count, item.count_b);
    const leftIcon = asStr(payload.left_icon, item.icon_key);
    const rightIcon = asStr(payload.right_icon, "star");
    const flipRows = Boolean(payload.flip_rows);
    visual = (
      <div className={flipRows ? "flex flex-col gap-2" : "grid grid-cols-2 gap-2"}>
        <div className="rounded-lg border border-[#2B241E]/40 bg-[#FAF6EE]/60 p-2">
          <p className="mb-1 text-[11px] font-extrabold text-[#68594B]">{flipRows ? "上面" : "左边"}</p>
          <div className="flex flex-wrap gap-1">
            {Array.from({ length: leftCount }, (_, i) => (
              <TokenIllustration key={`l-${i}`} iconKey={leftIcon} size={22} />
            ))}
          </div>
        </div>
        <div className="rounded-lg border border-[#2B241E]/40 bg-[#F4F9FE] p-2">
          <p className="mb-1 text-[11px] font-extrabold text-[#68594B]">{flipRows ? "下面" : "右边"}</p>
          <div className="flex flex-wrap gap-1">
            {Array.from({ length: rightCount }, (_, i) => (
              <TokenIllustration key={`r-${i}`} iconKey={rightIcon} size={22} tintHex="#2F72B0" />
            ))}
          </div>
        </div>
      </div>
    );
  } else if (kind === "coins") {
    const coins = asNumList(payload.coin_options);
    const itemName = asStr(payload.item_name, "小商品");
    const price = asNum(payload.price, item.count_a);
    const coinsMode = asStr(payload.coins_mode, "pay_exact");
    const paid = asNum(payload.paid_amount, 10);
    const secondName = asStr(payload.second_item_name, "小商品 2");
    const secondPrice = asNum(payload.second_price, 0);
    visual = (
      <div className="flex flex-col gap-2">
        {coinsMode === "cart_two" ? (
          <div className="grid grid-cols-2 gap-1.5 text-xs font-extrabold">
            <div className="flex items-center gap-1.5 rounded-lg border border-[#2B241E]/35 bg-[#FAF6EE]/70 px-2 py-1">
              <TokenIllustration iconKey={asStr(payload.icon_key, item.icon_key)} size={24} />
              <span className="truncate">{itemName}</span>
              <span className="ml-auto rounded border border-[#2B241E] bg-white px-1.5 py-0.5">{paid}元</span>
            </div>
            <div className="flex items-center gap-1.5 rounded-lg border border-[#2B241E]/35 bg-[#FAF6EE]/70 px-2 py-1">
              <TokenIllustration iconKey={asStr(payload.second_icon_key, item.icon_key)} size={24} />
              <span className="truncate">{secondName}</span>
              <span className="ml-auto rounded border border-[#2B241E] bg-white px-1.5 py-0.5">{secondPrice}元</span>
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-2 rounded-lg border border-[#2B241E]/35 bg-[#FAF6EE]/70 px-2.5 py-1.5 text-xs font-extrabold">
            <TokenIllustration iconKey={asStr(payload.icon_key, item.icon_key)} size={28} />
            <span>{itemName}</span>
            <span className="ml-auto rounded border border-[#2B241E] bg-white px-2 py-0.5">
              {coinsMode === "make_change" ? `价签 ${price}元 · 付 ${paid}元` : `价签 ${price}元`}
            </span>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2">
          {(coins.length > 0 ? coins : [1, 1, 1, 1, 1, 5, 10]).map((coin, cIdx) => (
            <span
              key={`coin-${cIdx}`}
              className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-[#2B241E] bg-white text-xs font-extrabold"
            >
              {coin}元
            </span>
          ))}
        </div>
      </div>
    );
  } else if (kind === "pattern") {
    const seq = asStrList(payload.sequence_icons);
    const blankIndex = asNum(payload.blank_index, seq.length);
    const showEndBlank = blankIndex >= seq.length || blankIndex < 0;
    visual = (
      <div className="flex flex-wrap items-center gap-1.5 rounded-lg bg-[#FAF6EE]/60 p-2">
        {seq.map((icon, sIdx) =>
          sIdx === blankIndex ? (
            <div key={`p-${sIdx}`} className="flex h-10 w-10 items-center justify-center rounded-lg border-2 border-dashed border-[#2B241E] bg-white text-base font-extrabold text-[#68594B]">
              ?
            </div>
          ) : (
            <div key={`p-${sIdx}`} className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#2B241E]/50 bg-white">
              <TokenIllustration iconKey={icon} size={26} />
            </div>
          ),
        )}
        {showEndBlank && (
          <div className="flex h-10 w-10 items-center justify-center rounded-lg border-2 border-dashed border-[#2B241E] bg-white text-base font-extrabold text-[#68594B]">
            ?
          </div>
        )}
      </div>
    );
  } else if (kind === "fair_share") {
    const total = asNum(payload.total_count, item.count_a);
    const groups = Math.max(2, Math.min(6, asNum(payload.groups, 2)));
    const uniformIcon = asStr(payload.icon_key, item.icon_key);
    visual = (
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap gap-1.5 rounded-lg border border-[#2B241E]/35 bg-[#FAF6EE]/60 p-2">
          {Array.from({ length: total }, (_, i) => (
            <TokenIllustration key={`fs-${i}`} iconKey={uniformIcon} size={24} />
          ))}
        </div>
        <div className={`grid gap-2 text-center text-[11px] font-bold text-[#68594B] ${groups >= 4 ? "grid-cols-4" : groups === 3 ? "grid-cols-3" : "grid-cols-2"}`}>
          {Array.from({ length: groups }, (_, gIdx) => (
            <div key={`fg-${gIdx}`} className="h-9 rounded-lg border border-dashed border-[#2B241E]/60 leading-9">
              份 {gIdx + 1}
            </div>
          ))}
        </div>
      </div>
    );
  } else {
    const count = asNum(payload.count, item.count_a);
    visual = (
      <div className="flex flex-wrap items-center gap-1.5 rounded-lg bg-[#FAF6EE]/70 p-2">
        {Array.from({ length: count }, (_, i) => (
          <TokenIllustration key={`c-${i}`} iconKey={item.icon_key} size={count > 10 ? 22 : 28} />
        ))}
      </div>
    );
  }

  return (
    <div className="worksheet-question flex flex-col justify-between gap-2.5 rounded-xl border border-[#2B241E]/50 p-3.5">
      <p className="text-sm font-bold leading-snug">
        {index + 1}. {item.prompt_zh}
      </p>
      <div className="my-1">{visual}</div>
      <div className="flex items-center justify-between gap-2 border-t border-dashed border-[#2B241E]/30 pt-2">
        <span className="text-sm font-extrabold">{item.equation_display}</span>
        <span className="inline-block h-8 w-16 shrink-0 rounded-lg border-2 border-[#2B241E]" />
      </div>
    </div>
  );
}
