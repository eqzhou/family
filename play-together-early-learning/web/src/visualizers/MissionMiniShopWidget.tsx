import { CheckCircle2, Coins, RotateCcw } from "lucide-react";
import { type ReactElement, useEffect, useState } from "react";
import { playCoinClink, playTapPop } from "../speech/soundEffects";
import type { MathVisualSpec } from "../types/api";
import { TokenIllustration } from "./SvgIcons";

interface Props {
  spec: MathVisualSpec;
  problemId: string;
  disabled: boolean;
  guided: boolean;
  expectedAnswer: string;
  onSubmitAnswer: (answer: string) => void;
}

const COIN_DENOMS: Array<{ value: number; label: string; style: string }> = [
  { value: 1, label: "1元", style: "rounded-full bg-[#F6D58E] text-[#2B241E]" },
  { value: 5, label: "5元", style: "rounded-xl bg-[#DDF2E5] text-[#225C3E]" },
  { value: 10, label: "10元", style: "rounded-xl bg-[#DCEAF7] text-[#204E7A]" },
];

export function MissionMiniShopWidget({
  spec,
  problemId,
  disabled,
  guided,
  expectedAnswer,
  onSubmitAnswer,
}: Props): ReactElement {
  const [trayCoins, setTrayCoins] = useState<number[]>([]);

  useEffect(() => {
    setTrayCoins([]);
  }, [problemId]);

  const isChange = spec.shop_mode === "make_change";
  const denoms = isChange ? COIN_DENOMS.filter((c) => c.value <= 5) : COIN_DENOMS;
  const traySum = trayCoins.reduce((acc, v) => acc + v, 0);

  return (
    <div className="flex w-full max-w-lg flex-col items-center gap-4 rounded-2xl border-2 border-[#2B241E]/20 bg-[#FFFDF8] p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-center gap-4">
        <TokenIllustration iconKey={spec.icon_key} size={72} />
        <div className="space-y-1 text-left">
          <div className="inline-flex flex-wrap items-center gap-2">
            <span className="text-lg font-extrabold text-[#2B241E]">{spec.shop_item_name_zh}</span>
            <span className="rounded-full bg-[#D96B43] px-3 py-0.5 text-sm font-extrabold text-white">
              ¥ {spec.shop_price} 元
            </span>
          </div>
          <p className="text-xs font-bold text-[#68594B]">
            {isChange
              ? "顾客付 1 张 10 元纸币，点硬币凑出应找回的钱！"
              : "点下面 1元 / 5元 / 10元 放进托盘凑齐价钱！"}
          </p>
        </div>
      </div>

      <div className="w-full rounded-2xl border-2 border-dashed border-[#2B241E]/30 bg-[#FAF6EE] p-3">
        <div className="mb-1.5 flex items-center justify-between text-xs font-extrabold text-[#68594B]">
          <span className="inline-flex items-center gap-1">
            <Coins className="h-3.5 w-3.5 text-[#D89216]" />
            {isChange ? "找零托盘（轻点撤回）" : "付款托盘（轻点撤回）"}
          </span>
          <span className="text-[#2B241E]">已放 {trayCoins.length} 枚</span>
        </div>
        <div className="flex min-h-[48px] flex-wrap items-center justify-center gap-1.5">
          {trayCoins.length === 0 ? (
            <span className="text-xs font-bold text-[#68594B]/60">点下面钱币放进托盘</span>
          ) : (
            trayCoins.map((val, idx) => {
              const meta = COIN_DENOMS.find((c) => c.value === val) ?? COIN_DENOMS[0];
              return (
                <button
                  key={`${val}-${idx}`}
                  type="button"
                  disabled={disabled}
                  onClick={() => {
                    playTapPop();
                    setTrayCoins((prev) => prev.filter((_, i) => i !== idx));
                  }}
                  className={`animate-pop border-2 border-[#2B241E] px-3 py-1 text-xs font-extrabold shadow-2xs active:scale-95 ${meta.style}`}
                >
                  {meta.label}
                </button>
              );
            })
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2.5">
        {denoms.map((coin) => (
          <button
            key={coin.value}
            type="button"
            disabled={disabled || trayCoins.length >= 16}
            onClick={() => {
              playCoinClink();
              setTrayCoins((prev) => [...prev, coin.value]);
            }}
            className={`border-2 border-[#2B241E] px-4 py-2 text-sm font-extrabold shadow-2xs transition hover:scale-105 active:scale-95 disabled:opacity-45 ${coin.style}`}
          >
            + {coin.label}
          </button>
        ))}
        <button
          type="button"
          disabled={disabled || trayCoins.length === 0}
          onClick={() => {
            playTapPop();
            setTrayCoins([]);
          }}
          className="inline-flex items-center gap-1 rounded-xl border border-[#2B241E]/30 bg-white px-3 py-2 text-xs font-bold disabled:opacity-40"
        >
          <RotateCcw className="h-3.5 w-3.5" /> 清空
        </button>
      </div>

      {guided ? (
        <span className="rounded-full bg-[#EBF7F0] px-4 py-1.5 text-sm font-extrabold text-[#225C3E]">
          正确答案：{expectedAnswer} 元
        </span>
      ) : (
        <button
          type="button"
          disabled={disabled || trayCoins.length === 0}
          onClick={() => {
            playTapPop();
            onSubmitAnswer(String(traySum));
          }}
          className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#2B241E] bg-[#388660] px-6 py-2.5 text-sm font-extrabold text-white active:scale-95 disabled:opacity-45"
        >
          <CheckCircle2 className="h-4 w-4" />
          {isChange ? "确认找零" : "付款结账"}
        </button>
      )}
    </div>
  );
}
