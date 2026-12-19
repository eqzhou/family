import { CheckCircle2, Coins, RotateCcw, ShoppingBag, Volume2 } from "lucide-react";
import { type ReactElement, useEffect, useState } from "react";
import { apiClient } from "../../services/apiClient";
import { speakText } from "../../speech/speechBridge";
import { playCoinClink, playGentleNudge, playSuccessChime, playTapPop } from "../../speech/soundEffects";
import type { MathProblem } from "../../types/api";
import { TokenIllustration } from "../SvgIcons";
import { BUDGET_SHELF_ITEMS, COIN_DENOMS, isOptimalCoinCombo } from "./miniShopData";

interface Props {
  childId: string;
  problem: MathProblem;
  difficulty?: 1 | 2;
  solved: boolean;
  roundNextLabel: string;
  onSolved: (msg: string, firstTry: boolean) => void;
  onFeedback: (msg: string) => void;
  onNext: () => void;
}

export function MiniShopPanel({
  childId,
  problem,
  difficulty = 1,
  solved,
  roundNextLabel,
  onSolved,
  onFeedback,
  onNext,
}: Props): ReactElement {
  const [trayCoins, setTrayCoins] = useState<number[]>([]);
  const [attempts, setAttempts] = useState(0);
  const [countCheckText, setCountCheckText] = useState("");
  const [budgetMode, setBudgetMode] = useState(false);
  const [budgetLimit, setBudgetLimit] = useState<10 | 15>(10);
  const [pickedIds, setPickedIds] = useState<string[]>([]);
  const [budgetSolved, setBudgetSolved] = useState(false);

  useEffect(() => {
    setTrayCoins([]);
    setAttempts(0);
    setCountCheckText("");
    setPickedIds([]);
    setBudgetSolved(false);
  }, [problem.problem_id]);

  const spec = problem.visual_spec;
  const isChangeMode = spec.shop_mode === "make_change";
  const isCartTwo = spec.shop_mode === "cart_two";
  const hideLiveTotal = difficulty === 2;
  const traySum = trayCoins.reduce((acc, v) => acc + v, 0);
  const maxDenom = isChangeMode && (spec.shop_paid ?? 10) <= 10 ? 5 : 10;
  const availableDenoms = COIN_DENOMS.filter((c) => c.value <= maxDenom);
  const pickedItems = BUDGET_SHELF_ITEMS.filter((item) => pickedIds.includes(item.id));
  const pickedSum = pickedItems.reduce((acc, item) => acc + item.price, 0);

  const handleCheckShop = () => {
    if (solved) return;
    const expected = Number(problem.expected_answer);
    const attemptNumber = attempts + 1;
    setAttempts(attemptNumber);
    const breakdown = trayCoins.join(" + ");
    setCountCheckText(`逐币点数：${breakdown} = ${traySum} 元`);
    if (traySum === expected) {
      playSuccessChime();
      const optimal = isOptimalCoinCombo(trayCoins, expected, maxDenom);
      const praise = optimal ? " 🏅 聪明小掌柜！用了最少张数！" : "";
      const itemName = spec.shop_item_name_zh || "宝贝";
      const msg = isChangeMode
        ? `找零准确！${breakdown} = ${traySum} 元，${spec.shop_paid ?? 10} 元买 ${spec.shop_price} 元的${itemName}找回 ${expected} 元！${praise}`
        : isCartTwo
          ? `两件结账成功！${breakdown} = ${traySum} 元！${praise}`
          : `付款成功！${breakdown} = ${traySum} 元，把${itemName}带回家啦！${praise}`;
      onSolved(msg, attemptNumber === 1);
      void speakText(msg, "zh-CN");
      apiClient.recordMathLabPracticeSafe(childId, {
        skillId: "mini_shop_coins",
        correct: true,
        attemptNumber,
        detailNote: `${spec.shop_mode}:${trayCoins.join("+")}${optimal ? ":opt" : ""}`,
      });
    } else {
      playGentleNudge();
      const diffMsg =
        traySum < expected
          ? `逐币点数：${breakdown} = ${traySum} 元，还差一点点，再添钱币试试！`
          : `逐币点数：${breakdown} = ${traySum} 元，放多了一点点，点盘子里的钱拿回几张！`;
      onFeedback(diffMsg);
      void speakText(diffMsg, "zh-CN");
      apiClient.recordMathLabPracticeSafe(childId, {
        skillId: "mini_shop_coins",
        correct: false,
        attemptNumber,
      });
    }
  };

  const handleCheckBudget = () => {
    if (pickedItems.length !== 2) {
      playGentleNudge();
      onFeedback("请从货架正好挑选 2 样宝贝放进购物篮哦！");
      return;
    }
    if (pickedSum <= budgetLimit) {
      playSuccessChime();
      setBudgetSolved(true);
      const left = budgetLimit - pickedSum;
      const msg = `预算高手！买了${pickedItems[0].name}和${pickedItems[1].name}共 ${pickedSum} 元，还剩 ${left} 元零花钱！`;
      onSolved(msg, true);
      void speakText(msg, "zh-CN");
      apiClient.recordMathLabPracticeSafe(childId, {
        skillId: "mini_shop_coins",
        correct: true,
        attemptNumber: 1,
        detailNote: `budget_${budgetLimit}:${pickedSum}`,
      });
    } else {
      playGentleNudge();
      onFeedback(`哎呀超预算啦！两样合计 ${pickedSum} 元，超过了 ${budgetLimit} 元，换一样便宜点的试试！`);
      apiClient.recordMathLabPracticeSafe(childId, {
        skillId: "mini_shop_coins",
        correct: false,
        attemptNumber: 1,
        detailNote: `over_budget_${budgetLimit}:${pickedSum}`,
      });
    }
  };

  const price = spec.shop_price ?? 5;
  const progressPct = !isChangeMode && price > 0 ? Math.min(100, (traySum / price) * 100) : 0;

  return (
    <div className="flex w-full flex-col items-center gap-4 rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-center gap-2">
        <button type="button" onClick={() => { playTapPop(); setBudgetMode(false); }} className={`rounded-full border px-3 py-1 text-xs font-extrabold ${!budgetMode ? "border-[#2B241E] bg-[#F6D58E]" : "border-[#2B241E]/25 bg-[#FAF6EE]"}`}>
          收银凑钱/找零
        </button>
        <button type="button" onClick={() => { playTapPop(); setBudgetMode(true); setPickedIds([]); setBudgetSolved(false); }} className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-extrabold ${budgetMode ? "border-[#2B241E] bg-[#F6D58E]" : "border-[#2B241E]/25 bg-[#FAF6EE]"}`}>
          <ShoppingBag className="h-3.5 w-3.5" /> 预算选购（买 2 样）
        </button>
        {budgetMode && ([10, 15] as const).map((lim) => (
          <button key={lim} type="button" onClick={() => { setBudgetLimit(lim); setPickedIds([]); setBudgetSolved(false); }} className={`rounded-full border px-2.5 py-1 text-[11px] font-extrabold ${budgetLimit === lim ? "border-[#388660] bg-[#EBF7F0] text-[#225C3E]" : "border-[#2B241E]/20 bg-white"}`}>
            有 {lim} 元
          </button>
        ))}
      </div>

      {budgetMode ? (
        <div className="flex w-full flex-col items-center gap-3">
          <p className="text-center text-sm font-extrabold text-[#2B241E]">
            你手里有 <span className="text-xl text-[#D96B43]">{budgetLimit} 元</span>，挑正好 2 样不超过预算！（已选 {pickedIds.length}/2，合计 {pickedSum} 元）
          </p>
          <div className="grid w-full grid-cols-2 gap-2 sm:grid-cols-5">
            {BUDGET_SHELF_ITEMS.map((item) => {
              const selected = pickedIds.includes(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={budgetSolved}
                  onClick={() => {
                    playTapPop();
                    setPickedIds((prev) =>
                      prev.includes(item.id)
                        ? prev.filter((id) => id !== item.id)
                        : prev.length < 2
                          ? [...prev, item.id]
                          : [prev[1], item.id],
                    );
                  }}
                  className={`flex flex-col items-center gap-1 rounded-2xl border-2 p-2.5 transition ${selected ? "border-[#388660] bg-[#EBF7F0]" : "border-[#2B241E]/15 bg-[#FAF6EE] hover:bg-[#FFF9EB]"}`}
                >
                  <TokenIllustration iconKey={item.iconKey} size={40} />
                  <span className="text-xs font-extrabold text-[#2B241E]">{item.name}</span>
                  <span className="rounded-full bg-[#D96B43] px-2 py-0.5 text-[11px] font-extrabold text-white">¥{item.price}</span>
                </button>
              );
            })}
          </div>
          {!budgetSolved ? (
            <button type="button" disabled={pickedIds.length !== 2} onClick={handleCheckBudget} className="rounded-full border-2 border-[#2B241E] bg-[#388660] px-7 py-2.5 text-base font-extrabold text-white disabled:opacity-45">
              放进篮子结账！
            </button>
          ) : (
            <button type="button" onClick={() => { setPickedIds([]); setBudgetSolved(false); onNext(); }} className="rounded-full border-2 border-[#2B241E] bg-[#D96B43] px-7 py-2.5 text-base font-extrabold text-white">
              {roundNextLabel}
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="flex w-full max-w-xl flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#FAF6EE] px-4 py-3">
            <div className="flex flex-wrap items-center gap-3">
              <TokenIllustration iconKey={spec.icon_key} size={64} />
              {isCartTwo && spec.shop_second_icon_key && (
                <>
                  <span className="text-xl font-extrabold text-[#68594B]">+</span>
                  <TokenIllustration iconKey={spec.shop_second_icon_key} size={64} />
                </>
              )}
              <div className="text-left">
                {isCartTwo ? (
                  <div className="flex flex-wrap items-center gap-1.5 text-sm font-extrabold text-[#2B241E]">
                    <span>{spec.shop_item_name_zh} ¥{spec.shop_paid}</span>
                    <span>+</span>
                    <span>{spec.shop_second_item_name_zh} ¥{spec.shop_second_price}</span>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-lg font-extrabold text-[#2B241E]">{spec.shop_item_name_zh}</span>
                    <span className="rounded-full bg-[#D96B43] px-2.5 py-0.5 text-xs font-extrabold text-white">¥ {price} 元</span>
                  </div>
                )}
                <p className="mt-1 text-xs font-bold text-[#68594B]">
                  {isChangeMode ? `💵 顾客递来：1 张 ${spec.shop_paid ?? 10} 元纸币，应找回多少？` : "可用 1/2/5/10 元凑出正好金额（最少张数获夸奖！）"}
                </p>
              </div>
            </div>
            <button type="button" aria-label="再听一遍题目" onClick={() => void speakText(problem.prompt_zh, "zh-CN")} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 border-[#2B241E] bg-[#F6D58E]">
              <Volume2 className="h-5 w-5" />
            </button>
          </div>

          <div className="w-full max-w-lg rounded-3xl border-2 border-dashed border-[#2B241E]/35 bg-[#FFFDF8] p-4">
            <div className="mb-2 flex items-center justify-between text-xs font-extrabold text-[#68594B]">
              <span className="inline-flex items-center gap-1"><Coins className="h-4 w-4 text-[#D89216]" />{isChangeMode ? "找零托盘" : "付款托盘"}</span>
              {hideLiveTotal && !solved ? (
                <span className="text-sm font-extrabold text-[#2B241E]">已放 {trayCoins.length} 枚</span>
              ) : (
                <span className={`text-sm font-extrabold ${!isChangeMode && traySum === price ? "text-[#388660]" : "text-[#2B241E]"}`}>
                  已放 {traySum} 元{!isChangeMode ? ` / ${price} 元` : ""}
                </span>
              )}
            </div>
            {!isChangeMode && !hideLiveTotal && (
              <div className="mb-2 h-2 w-full overflow-hidden rounded-full bg-[#F3EAD8]">
                <div className={`h-full transition-all ${traySum === price ? "bg-[#388660]" : traySum > price ? "bg-[#D96B43]" : "bg-[#F2B01E]"}`} style={{ width: `${progressPct}%` }} />
              </div>
            )}
            {countCheckText && <p role="status" className="mb-2 rounded-xl bg-[#FEF6E0] px-3 py-1 text-center text-xs font-extrabold text-[#7D520A]">{countCheckText}</p>}
            <div className="flex min-h-[56px] flex-wrap items-center justify-center gap-2">
              {trayCoins.length === 0 ? (
                <span className="text-xs font-bold text-[#68594B]/60">点下方钱币放进托盘（轻点撤回）</span>
              ) : trayCoins.map((val, idx) => {
                const meta = COIN_DENOMS.find((c) => c.value === val) ?? COIN_DENOMS[0];
                return (
                  <button key={`${val}-${idx}`} type="button" onClick={() => { if (!solved) { playTapPop(); setTrayCoins((p) => p.filter((_, i) => i !== idx)); } }} className={`animate-pop border-2 border-[#2B241E] px-3 py-1 text-sm font-extrabold ${meta.style}`}>
                    {meta.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2.5">
            {availableDenoms.map((coin) => (
              <button key={coin.value} type="button" disabled={solved || trayCoins.length >= 16} onClick={() => { playCoinClink(); setCountCheckText(""); setTrayCoins((p) => [...p, coin.value]); }} className={`border-2 border-[#2B241E] px-4 py-2.5 text-sm font-extrabold shadow-sm active:scale-95 disabled:opacity-45 ${coin.style}`}>
                + {coin.label}
              </button>
            ))}
            <button type="button" disabled={solved || trayCoins.length === 0} onClick={() => { playTapPop(); setTrayCoins([]); }} className="inline-flex items-center gap-1 rounded-xl border border-[#2B241E]/30 bg-[#FAF6EE] px-3 py-2.5 text-xs font-bold disabled:opacity-40">
              <RotateCcw className="h-3.5 w-3.5" /> 清空
            </button>
          </div>

          {!solved ? (
            <button type="button" disabled={trayCoins.length === 0} onClick={handleCheckShop} className="inline-flex items-center gap-2 rounded-full border-2 border-[#2B241E] bg-[#388660] px-7 py-2.5 text-base font-extrabold text-white disabled:opacity-45">
              <CheckCircle2 className="h-5 w-5" />
              {hideLiveTotal ? "放好了，结账核对！" : `核对 ${traySum} 元`}
            </button>
          ) : (
            <button type="button" onClick={() => { playTapPop(); onNext(); }} className="animate-pop rounded-full border-2 border-[#2B241E] bg-[#D96B43] px-7 py-2.5 text-base font-extrabold text-white">
              {roundNextLabel}
            </button>
          )}
        </>
      )}
    </div>
  );
}
