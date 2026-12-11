import { Check, Gift, Plus, Sparkles, Star, Trash2 } from "lucide-react";
import { type ReactElement, useState } from "react";
import { apiClient } from "../services/apiClient";
import { computeWishProgress } from "../services/resumeUi";
import type { ChildProfile, ChildStarSummary, StarWish } from "../types/api";
import { TokenIllustration } from "./SvgIcons";

interface Props {
  child: ChildProfile;
  starSummary: ChildStarSummary | null;
  wishes: StarWish[];
  onRefresh: () => void;
}

const QUICK_PRAISES: Array<{ label: string; delta: number }> = [
  { label: "主动收拾玩具", delta: 2 },
  { label: "认真阅读绘本", delta: 2 },
  { label: "帮忙做小家务", delta: 3 },
];

const WISH_ICONS: Array<{ key: string; label: string }> = [
  { key: "studio_storybook", label: "绘本" },
  { key: "studio_palette", label: "画画" },
  { key: "frog", label: "公园" },
  { key: "strawberry", label: "水果" },
  { key: "star", label: "星星" },
  { key: "bear", label: "玩具" },
];

export function ParentStarsWishPanel({
  child,
  starSummary,
  wishes,
  onRefresh,
}: Props): ReactElement {
  const [praiseReason, setPraiseReason] = useState("");
  const [praiseDelta, setPraiseDelta] = useState(2);
  const [newWishTitle, setNewWishTitle] = useState("");
  const [newWishCost, setNewWishCost] = useState(15);
  const [newWishIcon, setNewWishIcon] = useState("star");
  const [confirmRedeemId, setConfirmRedeemId] = useState<string | null>(null);
  const [showLedger, setShowLedger] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [errMsg, setErrMsg] = useState("");

  const avail = starSummary?.available_stars ?? 0;
  const total = starSummary?.total_earned ?? 0;
  const today = starSummary?.today_earned ?? 0;

  const runAction = async (task: () => Promise<void>, okText: string) => {
    if (busy) return;
    setBusy(true);
    setErrMsg("");
    setNotice("");
    try {
      await task();
      setNotice(okText);
      onRefresh();
    } catch (err: unknown) {
      setErrMsg(err instanceof Error ? err.message : "操作失败，请稍后重试");
    } finally {
      setBusy(false);
    }
  };

  const handleGrantPraise = (reason: string, delta: number) => {
    const clean = reason.trim();
    if (!clean) return;
    void runAction(async () => {
      await apiClient.grantParentBonusStars(child.id, { delta, reasonZh: clean });
      setPraiseReason("");
    }, `已为${child.display_name}送出 +${delta} 颗夸奖星！`);
  };

  const handleCreateWish = () => {
    const clean = newWishTitle.trim();
    if (!clean) return;
    void runAction(async () => {
      await apiClient.createChildWish(child.id, {
        titleZh: clean,
        costStars: newWishCost,
        iconKey: newWishIcon,
      });
      setNewWishTitle("");
    }, `已添加家庭心愿「${clean}」`);
  };

  const handleRedeemWish = (wish: StarWish) => {
    void runAction(async () => {
      await apiClient.redeemChildWish(child.id, wish.id);
      setConfirmRedeemId(null);
    }, `已兑现「${wish.title_zh}」（消耗 ${wish.cost_stars} ⭐）`);
  };

  const handleDeleteWish = (wish: StarWish) => {
    void runAction(async () => {
      await apiClient.deleteChildWish(child.id, wish.id);
    }, `已移除心愿「${wish.title_zh}」`);
  };

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-[#D89216]/35 bg-[#FFFDF4] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Star className="h-5 w-5 fill-[#D89216] text-[#D89216]" />
          <h3 className="text-base font-extrabold text-[#2B241E]">星星罐与家庭心愿</h3>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs font-extrabold">
          <span className="rounded-full bg-[#FEF6E0] px-2.5 py-1 text-[#7D520A]">
            可用 {avail} ⭐
          </span>
          <span className="rounded-full bg-[#EBF7F0] px-2.5 py-1 text-[#225C3E]">
            今日 +{today}
          </span>
          <span className="rounded-full bg-[#F3EAD8] px-2.5 py-1 text-[#43372C]">
            累计 {total} ⭐
          </span>
        </div>
      </div>

      {notice && (
        <p className="rounded-xl bg-[#EDF9F2] px-3 py-2 text-xs font-extrabold text-[#225C3E]">
          {notice}
        </p>
      )}
      {errMsg && (
        <p className="rounded-xl bg-[#FFF5EE] px-3 py-2 text-xs font-extrabold text-[#D96B43]">
          {errMsg}
        </p>
      )}

      {/* Offline parent bonus stars */}
      <div className="rounded-xl bg-[#FAF6EE] p-3">
        <p className="text-xs font-extrabold text-[#68594B]">
          <Sparkles className="mr-1 inline h-3.5 w-3.5 text-[#D89216]" />
          线下好习惯夸奖加星（不计入每日实验上限）：
        </p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {QUICK_PRAISES.map((item) => (
            <button
              key={item.label}
              type="button"
              disabled={busy}
              onClick={() => handleGrantPraise(item.label, item.delta)}
              className="rounded-full border border-[#D89216]/40 bg-white px-2.5 py-1 text-xs font-bold text-[#7D520A] hover:bg-[#FEF6E0] disabled:opacity-50"
            >
              {item.label} +{item.delta}⭐
            </button>
          ))}
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={praiseReason}
            onChange={(e) => setPraiseReason(e.target.value)}
            maxLength={40}
            placeholder="自定义夸奖理由，如：自己穿好鞋"
            className="min-w-[160px] flex-1 rounded-xl border border-[#2B241E]/20 bg-white px-3 py-1.5 text-xs font-semibold"
          />
          <select
            value={praiseDelta}
            onChange={(e) => setPraiseDelta(Number(e.target.value))}
            className="rounded-xl border border-[#2B241E]/20 bg-white px-2 py-1.5 text-xs font-bold"
          >
            {[1, 2, 3, 5, 10].map((n) => (
              <option key={n} value={n}>
                +{n}⭐
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={busy || !praiseReason.trim()}
            onClick={() => handleGrantPraise(praiseReason, praiseDelta)}
            className="rounded-xl bg-[#D89216] px-3 py-1.5 text-xs font-extrabold text-white disabled:opacity-50"
          >
            送出夸奖星
          </button>
        </div>
      </div>

      {/* Family wishes list */}
      <div className="flex flex-col gap-2">
        <p className="inline-flex items-center gap-1 text-xs font-extrabold text-[#68594B]">
          <Gift className="h-3.5 w-3.5 text-[#D96B43]" /> 家庭心愿兑换台（仅家长端可点击兑现）：
        </p>
        {wishes.map((wish) => {
          const prog = computeWishProgress(avail, wish.cost_stars);
          const confirming = confirmRedeemId === wish.id;
          return (
            <div
              key={wish.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#2B241E]/12 bg-white px-3 py-2"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <TokenIllustration iconKey={wish.icon_key} size={32} />
                <div className="min-w-0">
                  <div className="truncate text-xs font-extrabold text-[#2B241E]">
                    {wish.title_zh}
                  </div>
                  <div className="text-[11px] font-semibold text-[#68594B]">
                    {wish.cost_stars} ⭐
                    {wish.redeemed_count > 0 ? ` · 已兑现 ${wish.redeemed_count} 次` : ""}
                    {!prog.ready ? ` · 还差 ${prog.remaining} ⭐` : " · 可兑现"}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                {confirming ? (
                  <>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleRedeemWish(wish)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#388660] px-2.5 py-1 text-xs font-extrabold text-white"
                    >
                      <Check className="h-3.5 w-3.5" /> 确认兑现
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmRedeemId(null)}
                      className="rounded-lg border border-[#2B241E]/20 px-2 py-1 text-xs font-bold text-[#68594B]"
                    >
                      取消
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={busy || !prog.ready}
                    onClick={() => setConfirmRedeemId(wish.id)}
                    className="rounded-lg border border-[#388660]/40 bg-[#EDF9F2] px-2.5 py-1 text-xs font-extrabold text-[#225C3E] hover:bg-[#DDF2E5] disabled:opacity-45"
                  >
                    兑现心愿
                  </button>
                )}
                <button
                  type="button"
                  aria-label={`删除心愿${wish.title_zh}`}
                  disabled={busy}
                  onClick={() => handleDeleteWish(wish)}
                  className="rounded-lg p-1 text-[#68594B] hover:bg-[#FFF5EE] hover:text-[#D96B43]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          );
        })}

        {/* Add new wish */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <input
            type="text"
            value={newWishTitle}
            onChange={(e) => setNewWishTitle(e.target.value)}
            maxLength={36}
            placeholder="新增家庭心愿，如：去动物园看长颈鹿"
            className="min-w-[150px] flex-1 rounded-xl border border-[#2B241E]/20 bg-white px-3 py-1.5 text-xs font-semibold"
          />
          <select
            value={newWishIcon}
            onChange={(e) => setNewWishIcon(e.target.value)}
            className="rounded-xl border border-[#2B241E]/20 bg-white px-2 py-1.5 text-xs font-bold"
          >
            {WISH_ICONS.map((ic) => (
              <option key={ic.key} value={ic.key}>
                {ic.label}
              </option>
            ))}
          </select>
          <input
            type="number"
            min={1}
            max={500}
            value={newWishCost}
            onChange={(e) => setNewWishCost(Math.max(1, Math.min(500, Number(e.target.value) || 1)))}
            className="w-18 rounded-xl border border-[#2B241E]/20 bg-white px-2 py-1.5 text-xs font-bold"
            aria-label="心愿所需星星数"
          />
          <button
            type="button"
            disabled={busy || !newWishTitle.trim()}
            onClick={handleCreateWish}
            className="inline-flex items-center gap-1 rounded-xl border border-[#2B241E] bg-[#F6D58E] px-3 py-1.5 text-xs font-extrabold text-[#2B241E] disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" /> 添加心愿
          </button>
        </div>
      </div>

      {/* Collapsible recent ledger */}
      {starSummary && starSummary.recent_events.length > 0 && (
        <div>
          <button
            type="button"
            onClick={() => setShowLedger((v) => !v)}
            className="text-xs font-extrabold text-[#2F72B0] hover:underline"
          >
            {showLedger ? "收起最近星星明细 ▲" : `查看最近 ${starSummary.recent_events.length} 条星星明细 ▼`}
          </button>
          {showLedger && (
            <ul className="mt-2 space-y-1">
              {starSummary.recent_events.map((ev) => (
                <li
                  key={ev.id}
                  className="flex items-center justify-between gap-2 rounded-lg bg-[#FAF6EE] px-2.5 py-1.5 text-[11px] font-semibold"
                >
                  <span className="truncate text-[#2B241E]">
                    {ev.event_date} · {ev.reason_zh}
                  </span>
                  <span className={ev.delta > 0 ? "font-extrabold text-[#7D520A]" : "font-extrabold text-[#388660]"}>
                    {ev.delta > 0 ? `+${ev.delta}⭐` : `${ev.delta}⭐`}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
