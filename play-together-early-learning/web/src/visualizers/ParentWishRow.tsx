import { Check, Pencil, Trash2, X } from "lucide-react";
import { type ReactElement, useState } from "react";
import { computeWishProgress } from "../services/resumeUi";
import type { StarWish } from "../types/api";
import { TokenIllustration } from "./SvgIcons";

interface Props {
  wish: StarWish;
  availableStars: number;
  busy: boolean;
  onRedeem: (wish: StarWish) => void;
  onUpdate: (wish: StarWish, patch: { titleZh: string; costStars: number }) => void;
  onDelete: (wish: StarWish) => void;
}

export function ParentWishRow({
  wish,
  availableStars,
  busy,
  onRedeem,
  onUpdate,
  onDelete,
}: Props): ReactElement {
  const [mode, setMode] = useState<"idle" | "redeem" | "delete" | "edit">("idle");
  const [editTitle, setEditTitle] = useState(wish.title_zh);
  const [editCost, setEditCost] = useState(wish.cost_stars);

  const prog = computeWishProgress(availableStars, wish.cost_stars);

  if (mode === "edit") {
    return (
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#D89216]/50 bg-[#FEF6E0]/60 px-3 py-2">
        <input
          type="text"
          value={editTitle}
          onChange={(e) => setEditTitle(e.target.value)}
          maxLength={36}
          aria-label="编辑心愿标题"
          className="min-w-[140px] flex-1 rounded-lg border border-[#2B241E]/25 bg-white px-2.5 py-1 text-xs font-semibold"
        />
        <input
          type="number"
          min={1}
          max={500}
          value={editCost}
          onChange={(e) => setEditCost(Math.max(1, Math.min(500, Number(e.target.value) || 1)))}
          aria-label="编辑心愿所需星星"
          className="w-18 rounded-lg border border-[#2B241E]/25 bg-white px-2 py-1 text-xs font-bold"
        />
        <button
          type="button"
          disabled={busy || !editTitle.trim()}
          onClick={() => {
            onUpdate(wish, { titleZh: editTitle.trim(), costStars: editCost });
            setMode("idle");
          }}
          className="inline-flex items-center gap-1 rounded-lg bg-[#388660] px-2.5 py-1 text-xs font-extrabold text-white disabled:opacity-50"
        >
          <Check className="h-3.5 w-3.5" /> 保存
        </button>
        <button
          type="button"
          onClick={() => {
            setEditTitle(wish.title_zh);
            setEditCost(wish.cost_stars);
            setMode("idle");
          }}
          className="rounded-lg border border-[#2B241E]/20 bg-white px-2 py-1 text-xs font-bold text-[#68594B]"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#2B241E]/12 bg-white px-3 py-2">
      <div className="flex min-w-0 items-center gap-2.5">
        <TokenIllustration iconKey={wish.icon_key} size={32} />
        <div className="min-w-0">
          <div className="truncate text-xs font-extrabold text-[#2B241E]">{wish.title_zh}</div>
          <div className="text-[11px] font-semibold text-[#68594B]">
            {wish.cost_stars} ⭐
            {wish.redeemed_count > 0 ? ` · 已兑现 ${wish.redeemed_count} 次` : ""}
            {!prog.ready ? ` · 还差 ${prog.remaining} ⭐` : " · 可兑现"}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1.5">
        {mode === "redeem" ? (
          <>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                onRedeem(wish);
                setMode("idle");
              }}
              className="inline-flex items-center gap-1 rounded-lg bg-[#388660] px-2.5 py-1 text-xs font-extrabold text-white"
            >
              <Check className="h-3.5 w-3.5" /> 确认兑现
            </button>
            <button
              type="button"
              onClick={() => setMode("idle")}
              className="rounded-lg border border-[#2B241E]/20 px-2 py-1 text-xs font-bold text-[#68594B]"
            >
              取消
            </button>
          </>
        ) : mode === "delete" ? (
          <>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                onDelete(wish);
                setMode("idle");
              }}
              className="rounded-lg bg-[#D96B43] px-2.5 py-1 text-xs font-extrabold text-white"
            >
              确认移除
            </button>
            <button
              type="button"
              onClick={() => setMode("idle")}
              className="rounded-lg border border-[#2B241E]/20 px-2 py-1 text-xs font-bold text-[#68594B]"
            >
              取消
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              disabled={busy || !prog.ready}
              onClick={() => setMode("redeem")}
              className="min-h-8 rounded-lg border border-[#388660]/40 bg-[#EDF9F2] px-2.5 py-1 text-xs font-extrabold text-[#225C3E] hover:bg-[#DDF2E5] disabled:opacity-45"
            >
              兑现心愿
            </button>
            <button
              type="button"
              aria-label={`编辑心愿${wish.title_zh}`}
              disabled={busy}
              onClick={() => {
                setEditTitle(wish.title_zh);
                setEditCost(wish.cost_stars);
                setMode("edit");
              }}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-[#68594B] hover:bg-[#FAF6EE] hover:text-[#2B241E]"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              aria-label={`删除心愿${wish.title_zh}`}
              disabled={busy}
              onClick={() => setMode("delete")}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-[#68594B] hover:bg-[#FFF5EE] hover:text-[#D96B43]"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </>
        )}
      </div>
    </div>
  );
}
