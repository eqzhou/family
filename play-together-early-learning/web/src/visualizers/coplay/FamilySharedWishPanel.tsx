import { Gift, Plus, Trash2 } from "lucide-react";
import { type FormEvent, type ReactElement, useCallback, useEffect, useState } from "react";
import { apiClient } from "../../services/apiClient";
import { playSuccessChime } from "../../speech/soundEffects";
import type { FamilySharedWish, FamilyWishesBundle } from "../../types/api";
import { ParentPinGateModal } from "../ParentPinGateModal";
import { TokenIllustration } from "../SvgIcons";

interface Props {
  consoleLockEnabled: boolean;
  onStarsUpdated?: () => void;
}

const SIBLING_BAR_COLORS = ["#388660", "#D96B43", "#2F72B0", "#D89216", "#8A346F"];

export function FamilySharedWishPanel({
  consoleLockEnabled,
  onStarsUpdated,
}: Props): ReactElement {
  const [bundle, setBundle] = useState<FamilyWishesBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [title, setTitle] = useState("");
  const [targetStars, setTargetStars] = useState(40);
  const [notice, setNotice] = useState("");
  const [errMsg, setErrMsg] = useState("");
  const [pinTargetWish, setPinTargetWish] = useState<FamilySharedWish | null>(null);

  const loadWishes = useCallback(async () => {
    setLoading(true);
    setErrMsg("");
    try {
      setBundle(await apiClient.getFamilyWishes());
    } catch (err: unknown) {
      setErrMsg(err instanceof Error ? err.message : "全家心愿加载失败，请重试");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadWishes();
  }, [loadWishes]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    const clean = title.trim();
    if (!clean || busy) return;
    setBusy(true);
    setErrMsg("");
    setNotice("");
    try {
      const res = await apiClient.createFamilyWish({ titleZh: clean, targetStars });
      setBundle(res.bundle);
      setTitle("");
      setNotice(`已添加全家大心愿「${clean}」`);
    } catch (err: unknown) {
      setErrMsg(err instanceof Error ? err.message : "添加全家大心愿失败");
    } finally {
      setBusy(false);
    }
  };

  const executeRedeem = async (wish: FamilySharedWish, parentPin = "") => {
    setBusy(true);
    setErrMsg("");
    setNotice("");
    try {
      const res = await apiClient.redeemFamilyWish(wish.id, parentPin);
      setBundle(res.bundle);
      playSuccessChime();
      setNotice(`太棒啦！已兑现全家大心愿「${wish.title_zh}」`);
      onStarsUpdated?.();
    } catch (err: unknown) {
      setErrMsg(err instanceof Error ? err.message : "兑现失败，请稍后重试");
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (wish: FamilySharedWish) => {
    if (busy) return;
    setBusy(true);
    setErrMsg("");
    setNotice("");
    try {
      await apiClient.deleteFamilyWish(wish.id);
      await loadWishes();
      setNotice(`已移除「${wish.title_zh}」`);
    } catch (err: unknown) {
      setErrMsg(err instanceof Error ? err.message : "移除失败，请重试");
    } finally {
      setBusy(false);
    }
  };

  if (loading && !bundle) {
    return (
      <div className="paper-card rounded-3xl p-8 text-center text-sm font-bold text-[#68594B]">
        正在汇总全家合力星星...
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {notice && (
        <p className="rounded-2xl bg-[#EDF9F2] px-4 py-2.5 text-xs font-extrabold text-[#225C3E]">
          {notice}
        </p>
      )}
      {errMsg && (
        <p role="alert" className="rounded-2xl bg-[#FFF5EE] px-4 py-2.5 text-xs font-extrabold text-[#D96B43]">
          {errMsg}
        </p>
      )}

      {bundle && (
        <section className="paper-card rounded-3xl border-2 border-[#D89216]/35 bg-gradient-to-br from-[#FFF9EA] to-[#FFFDF8] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-extrabold text-[#2B241E]">全家星星合力池</h2>
            <span className="rounded-full bg-[#FEF6E0] px-3.5 py-1 text-sm font-extrabold text-[#7D520A]">
              合计可用 {bundle.total_available_stars} ⭐
            </span>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {bundle.children_contributions.map((ch, idx) => (
              <span
                key={ch.child_id}
                className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-xs font-extrabold text-[#2B241E] ring-1 ring-[#2B241E]/12"
              >
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: SIBLING_BAR_COLORS[idx % SIBLING_BAR_COLORS.length] }}
                />
                {ch.avatar_emoji || "🌟"} {ch.display_name}：{ch.available_stars} ⭐
              </span>
            ))}
          </div>
        </section>
      )}

      <div className="grid grid-cols-1 gap-3.5">
        {(bundle?.wishes ?? []).map((wish) => {
          const totalAvail = bundle?.total_available_stars ?? 0;
          const pct = Math.min(100, Math.round((totalAvail / Math.max(1, wish.target_stars)) * 100));
          return (
            <section
              key={wish.id}
              className={`paper-card rounded-3xl border-2 p-4 sm:p-5 ${
                wish.ready_to_redeem ? "border-[#388660] bg-[#EDF9F2]" : "border-[#2B241E]/14 bg-[#FFFDF8]"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <TokenIllustration iconKey={wish.icon_key} size={50} />
                  <div>
                    <h3 className="text-base font-extrabold text-[#2B241E]">{wish.title_zh}</h3>
                    <p className="text-xs font-bold text-[#7D520A]">
                      全家目标 {wish.target_stars} ⭐ · 当前 {totalAvail}/{wish.target_stars} ⭐
                      {wish.redeemed_count > 0 && ` · 已实现 ${wish.redeemed_count} 次`}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busy || !wish.ready_to_redeem}
                    onClick={() => {
                      if (consoleLockEnabled) setPinTargetWish(wish);
                      else void executeRedeem(wish);
                    }}
                    className="tactile-btn inline-flex items-center gap-1 rounded-full border-[#225C3E] bg-[#388660] px-4 py-1.5 text-xs font-extrabold text-white disabled:opacity-45"
                  >
                    <Gift className="h-3.5 w-3.5" />
                    {wish.ready_to_redeem ? "全家兑现" : `差 ${Math.max(0, wish.target_stars - totalAvail)}⭐`}
                  </button>
                  <button
                    type="button"
                    aria-label={`移除心愿 ${wish.title_zh}`}
                    disabled={busy}
                    onClick={() => void handleDelete(wish)}
                    className="flex h-8 w-8 items-center justify-center rounded-full border border-[#D96B43]/30 bg-white text-[#D96B43]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Stacked sibling contribution progress bar */}
              <div className="mt-3 flex h-4 overflow-hidden rounded-full bg-white ring-1 ring-[#2B241E]/12">
                {(bundle?.children_contributions ?? []).map((ch, idx) => {
                  const segPct = Math.min(100, (ch.available_stars / Math.max(1, wish.target_stars)) * 100);
                  if (segPct <= 0) return null;
                  return (
                    <div
                      key={ch.child_id}
                      title={`${ch.display_name} 贡献 ${ch.available_stars}⭐`}
                      style={{
                        width: `${segPct}%`,
                        backgroundColor: SIBLING_BAR_COLORS[idx % SIBLING_BAR_COLORS.length],
                      }}
                      className="h-full transition-all duration-300"
                    />
                  );
                })}
              </div>
              <p className="mt-1.5 text-[11px] font-semibold text-[#68594B]">
                达成度 {pct}% · 兑现时按各位宝贝可用星星均衡分摊扣除
              </p>
            </section>
          );
        })}
      </div>

      <form
        onSubmit={(e) => void handleCreate(e)}
        className="paper-card flex flex-wrap items-center gap-2 rounded-2xl p-4"
      >
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={40}
          placeholder="添加全家合力大心愿，如：去海洋馆看白鲸"
          className="min-w-[180px] flex-1 rounded-xl border border-[#2B241E]/20 bg-[#FAF5EB] px-3 py-2 text-xs font-semibold"
        />
        <input
          type="number"
          min={1}
          max={1000}
          value={targetStars}
          onChange={(e) => setTargetStars(Math.max(1, Math.min(1000, Number(e.target.value) || 1)))}
          aria-label="全家大心愿所需星星数"
          className="w-20 rounded-xl border border-[#2B241E]/20 bg-[#FAF5EB] px-2.5 py-2 text-xs font-bold"
        />
        <button
          type="submit"
          disabled={busy || !title.trim()}
          className="inline-flex items-center gap-1 rounded-xl border-2 border-[#2B241E] bg-[#F6D58E] px-4 py-2 text-xs font-extrabold text-[#2B241E] disabled:opacity-50"
        >
          <Plus className="h-3.5 w-3.5" /> 新增共享心愿
        </button>
      </form>

      {pinTargetWish && (
        <ParentPinGateModal
          onCancel={() => setPinTargetWish(null)}
          onVerified={(verifiedPin) => {
            const target = pinTargetWish;
            setPinTargetWish(null);
            void executeRedeem(target, verifiedPin);
          }}
        />
      )}
    </div>
  );
}
