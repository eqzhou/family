import { CheckCircle2, Coins, RotateCcw, Volume2 } from "lucide-react";
import { type ReactElement, useEffect, useState } from "react";
import { apiClient } from "../../services/apiClient";
import { speakText } from "../../speech/speechBridge";
import {
  playCoinClink,
  playGentleNudge,
  playSuccessChime,
  playTapPop,
} from "../../speech/soundEffects";
import type { MathProblem } from "../../types/api";
import { TokenIllustration } from "../SvgIcons";

interface Props {
  childId: string;
  problem: MathProblem;
  solved: boolean;
  onSolved: (msg: string) => void;
  onFeedback: (msg: string) => void;
  onNext: () => void;
}

const COIN_DENOMS: Array<{ value: number; label: string; style: string }> = [
  { value: 1, label: "1 元", style: "rounded-full bg-[#F6D58E] text-[#2B241E]" },
  { value: 5, label: "5 元", style: "rounded-xl bg-[#DDF2E5] text-[#225C3E]" },
  { value: 10, label: "10 元", style: "rounded-xl bg-[#DCEAF7] text-[#204E7A]" },
];

export function MiniShopPanel({
  childId,
  problem,
  solved,
  onSolved,
  onFeedback,
  onNext,
}: Props): ReactElement {
  const [trayCoins, setTrayCoins] = useState<number[]>([]);

  useEffect(() => {
    setTrayCoins([]);
  }, [problem.problem_id]);

  const spec = problem.visual_spec;
  const isChangeMode = spec.shop_mode === "make_change";
  const traySum = trayCoins.reduce((acc, v) => acc + v, 0);
  const availableDenoms = isChangeMode
    ? COIN_DENOMS.filter((c) => c.value <= 5)
    : COIN_DENOMS;

  const handleAddCoin = (val: number) => {
    if (solved || trayCoins.length >= 16) return;
    playCoinClink();
    setTrayCoins((prev) => [...prev, val]);
  };

  const handleRemoveCoin = (idx: number) => {
    if (solved) return;
    playTapPop();
    setTrayCoins((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleCheckShop = () => {
    if (solved) return;
    const expected = Number(problem.expected_answer);
    if (traySum === expected) {
      playSuccessChime();
      const itemName = spec.shop_item_name_zh || "宝贝";
      const msg = isChangeMode
        ? `小掌柜算得一分不差！10 元买 ${spec.shop_price} 元的${itemName}，正好找回 ${expected} 元！`
        : `付款成功！正好凑齐 ${expected} 元，把${itemName}开心带回家啦！`;
      onSolved(msg);
      void speakText(msg, "zh-CN");
      apiClient.recordMathLabPracticeSafe(childId, {
        skillId: "mini_shop_coins",
        correct: true,
        detailNote: `${problem.equation_display} -> ${trayCoins.join("+")}`,
      });
    } else {
      playGentleNudge();
      const diffMsg =
        traySum < expected
          ? `现在盘子里有 ${traySum} 元，还不够哦，再添一点钱试试！`
          : `现在盘子里有 ${traySum} 元，放多了一点点，点盘子里的钱可以拿回几张哦！`;
      onFeedback(diffMsg);
      void speakText(diffMsg, "zh-CN");
      apiClient.recordMathLabPracticeSafe(childId, {
        skillId: "mini_shop_coins",
        correct: false,
      });
    }
  };

  const price = spec.shop_price ?? 5;
  const progressPct = !isChangeMode && price > 0 ? Math.min(100, (traySum / price) * 100) : 0;

  return (
    <div className="flex w-full flex-col items-center gap-5 rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] p-5 sm:p-6">
      <div className="flex w-full max-w-xl flex-wrap items-center justify-between gap-4 rounded-2xl bg-[#FAF6EE] px-5 py-4">
        <div className="flex items-center gap-4">
          <TokenIllustration iconKey={spec.icon_key} size={82} />
          <div className="text-left">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xl font-extrabold text-[#2B241E]">{spec.shop_item_name_zh}</span>
              <span className="rounded-full bg-[#D96B43] px-3 py-0.5 text-sm font-extrabold text-white">
                ¥ {price} 元
              </span>
            </div>
            {isChangeMode ? (
              <div className="mt-2 inline-flex items-center gap-2 rounded-xl border-2 border-[#2B241E]/25 bg-[#DCEAF7] px-3 py-1 text-xs font-extrabold text-[#204E7A]">
                <span>💵 顾客递来：1 张 10 元纸币</span>
              </div>
            ) : (
              <p className="mt-1 text-xs font-bold text-[#68594B] sm:text-sm">
                点下面钱币，凑出正好 {price} 元买下它！
              </p>
            )}
          </div>
        </div>
        <button
          type="button"
          aria-label="再听一遍题目"
          onClick={() => void speakText(problem.prompt_zh, "zh-CN")}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 border-[#2B241E] bg-[#F6D58E]"
        >
          <Volume2 className="h-5 w-5" />
        </button>
      </div>

      <div className="w-full max-w-lg rounded-3xl border-2 border-dashed border-[#2B241E]/35 bg-[#FFFDF8] p-4">
        <div className="mb-2 flex items-center justify-between text-xs font-extrabold text-[#68594B]">
          <span className="inline-flex items-center gap-1">
            <Coins className="h-4 w-4 text-[#D89216]" />
            {isChangeMode ? "找零托盘（点钱币可拿回）" : "付款托盘（点钱币可拿回）"}
          </span>
          <span
            className={`text-base font-extrabold ${
              !isChangeMode && traySum === price
                ? "text-[#388660]"
                : !isChangeMode && traySum > price
                  ? "text-[#D96B43]"
                  : "text-[#2B241E]"
            }`}
          >
            已放 {traySum} 元{!isChangeMode ? ` / ${price} 元` : ""}
          </span>
        </div>

        {!isChangeMode && (
          <div className="mb-3 h-2 w-full overflow-hidden rounded-full bg-[#F3EAD8]">
            <div
              className={`h-full transition-all duration-200 ${
                traySum === price
                  ? "bg-[#388660]"
                  : traySum > price
                    ? "bg-[#D96B43]"
                    : "bg-[#F2B01E]"
              }`}
              style={{ width: `${progressPct}%` }}
            />
          </div>
        )}

        <div className="flex min-h-[64px] flex-wrap items-center justify-center gap-2">
          {trayCoins.length === 0 ? (
            <span className="text-xs font-bold text-[#68594B]/60">
              点下方钱币放进托盘（轻点已放的钱币即可撤回）
            </span>
          ) : (
            trayCoins.map((val, idx) => {
              const meta = COIN_DENOMS.find((c) => c.value === val) ?? COIN_DENOMS[0];
              return (
                <button
                  key={`${val}-${idx}`}
                  type="button"
                  onClick={() => handleRemoveCoin(idx)}
                  className={`animate-pop border-2 border-[#2B241E] px-3.5 py-1.5 text-sm font-extrabold shadow-sm active:scale-95 ${meta.style}`}
                >
                  {meta.label}
                </button>
              );
            })
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3">
        {availableDenoms.map((coin) => (
          <button
            key={coin.value}
            type="button"
            disabled={solved || trayCoins.length >= 16}
            onClick={() => handleAddCoin(coin.value)}
            className={`border-2 border-[#2B241E] px-6 py-3 text-base font-extrabold shadow-sm transition hover:scale-105 active:scale-95 disabled:opacity-45 ${coin.style}`}
          >
            + {coin.label}
          </button>
        ))}
        <button
          type="button"
          disabled={solved || trayCoins.length === 0}
          onClick={() => {
            playTapPop();
            setTrayCoins([]);
          }}
          className="inline-flex items-center gap-1 rounded-xl border border-[#2B241E]/30 bg-[#FAF6EE] px-3.5 py-3 text-xs font-bold disabled:opacity-40"
        >
          <RotateCcw className="h-4 w-4" /> 清空
        </button>
      </div>

      {!solved ? (
        <button
          type="button"
          disabled={trayCoins.length === 0}
          onClick={handleCheckShop}
          className="inline-flex items-center gap-2 rounded-full border-2 border-[#2B241E] bg-[#388660] px-7 py-3 text-base font-extrabold text-white active:scale-95 disabled:opacity-45"
        >
          <CheckCircle2 className="h-5 w-5" />
          {isChangeMode ? `找回 ${traySum} 元，确认！` : `支付 ${traySum} 元，结账！`}
        </button>
      ) : (
        <button
          type="button"
          onClick={() => {
            playTapPop();
            onNext();
          }}
          className="animate-pop rounded-full border-2 border-[#2B241E] bg-[#D96B43] px-7 py-3 text-base font-extrabold text-white active:scale-95"
        >
          下一位小顾客 →
        </button>
      )}
    </div>
  );
}
