import { Sparkles, Volume2 } from "lucide-react";
import { type ReactElement, useEffect, useState } from "react";
import { apiClient } from "../../services/apiClient";
import { speakText, stopSpeaking } from "../../speech/speechBridge";
import {
  playFanfare,
  playGentleNudge,
  playSuccessChime,
  playTapPop,
} from "../../speech/soundEffects";
import { TokenIllustration } from "../SvgIcons";

interface Props {
  childId: string;
  onStarEarned: () => void;
}

interface SortItem {
  icon: string;
  name: string;
  bucket: "left" | "right";
}

interface SortTheme {
  id: string;
  title: string;
  voicePrompt: string;
  leftLabel: string;
  leftIcon: string;
  leftBg: string;
  rightLabel: string;
  rightIcon: string;
  rightBg: string;
  items: SortItem[];
}

const SORT_THEMES: SortTheme[] = [
  {
    id: "fruit_vs_animal",
    title: "🍎 水果 vs 🦆 小动物",
    voicePrompt: "帮它们找篮子！水果放左边，小动物放右边！",
    leftLabel: "香甜水果",
    leftIcon: "apple",
    leftBg: "bg-[#FFF5EE] border-[#D96B43]",
    rightLabel: "可爱小动物",
    rightIcon: "duck",
    rightBg: "bg-[#EBF7F0] border-[#388660]",
    items: [
      { icon: "strawberry", name: "草莓", bucket: "left" },
      { icon: "rabbit", name: "小兔子", bucket: "right" },
      { icon: "banana", name: "香蕉", bucket: "left" },
      { icon: "cat", name: "小橘猫", bucket: "right" },
      { icon: "apple", name: "红苹果", bucket: "left" },
      { icon: "bear", name: "小熊", bucket: "right" },
    ],
  },
  {
    id: "vehicle_vs_animal",
    title: "🚗 轮子车车 vs 🐾 小动物",
    voicePrompt: "滴答滴答分类啦！会跑的车车放左边，小动物放右边！",
    leftLabel: "有轮子的车",
    leftIcon: "car",
    leftBg: "bg-[#EBF3FA] border-[#2F72B0]",
    rightLabel: "森林小动物",
    rightIcon: "dino",
    rightBg: "bg-[#EBF7F0] border-[#388660]",
    items: [
      { icon: "car", name: "小蓝车", bucket: "left" },
      { icon: "frog", name: "小青蛙", bucket: "right" },
      { icon: "bus", name: "黄巴士", bucket: "left" },
      { icon: "pig", name: "小粉猪", bucket: "right" },
      { icon: "dog", name: "小狗狗", bucket: "right" },
    ],
  },
  {
    id: "warm_vs_cool_color",
    title: "🔴 暖暖红黄 vs 🔵 清爽蓝绿",
    voicePrompt: "按颜色找回家！红色黄色放左边，蓝色绿色放右边！",
    leftLabel: "红色和黄色",
    leftIcon: "color_red",
    leftBg: "bg-[#FFF8EB] border-[#D89216]",
    rightLabel: "蓝色和绿色",
    rightIcon: "color_blue",
    rightBg: "bg-[#EBF3FA] border-[#2F72B0]",
    items: [
      { icon: "strawberry", name: "红草莓", bucket: "left" },
      { icon: "frog", name: "绿青蛙", bucket: "right" },
      { icon: "duck", name: "小黄鸭", bucket: "left" },
      { icon: "bird", name: "蓝小鸟", bucket: "right" },
      { icon: "banana", name: "黄香蕉", bucket: "left" },
      { icon: "dino", name: "绿恐龙", bucket: "right" },
    ],
  },
];

export function ToddlerSortLab({ childId, onStarEarned }: Props): ReactElement {
  const [themeIdx, setThemeIdx] = useState(0);
  const [itemIdx, setItemIdx] = useState(0);
  const [leftBag, setLeftBag] = useState<string[]>([]);
  const [rightBag, setRightBag] = useState<string[]>([]);
  const [done, setDone] = useState(false);
  const [feedbackTone, setFeedbackTone] = useState<"ok" | "retry">("ok");
  const [feedback, setFeedback] = useState("");

  const theme = SORT_THEMES[themeIdx] ?? SORT_THEMES[0];
  const currentItem = theme.items[itemIdx] ?? null;

  useEffect(() => {
    void speakText(theme.voicePrompt, "zh-CN");
    return () => stopSpeaking();
  }, [theme.voicePrompt]);

  const switchTheme = (idx: number) => {
    playTapPop();
    setThemeIdx(idx);
    setItemIdx(0);
    setLeftBag([]);
    setRightBag([]);
    setDone(false);
    setFeedbackTone("ok");
    setFeedback("");
  };

  const handlePutBucket = (side: "left" | "right") => {
    if (done || !currentItem) return;
    if (currentItem.bucket === side) {
      setFeedbackTone("ok");
      if (side === "left") {
        setLeftBag((prev) => [...prev, currentItem.icon]);
      } else {
        setRightBag((prev) => [...prev, currentItem.icon]);
      }
      const nextIdx = itemIdx + 1;
      if (nextIdx >= theme.items.length) {
        playFanfare();
        setDone(true);
        const msg = "太棒啦！所有宝贝都整整齐齐分进自己的篮子里啦！";
        setFeedback(msg);
        onStarEarned();
        void speakText(msg, "zh-CN");
        apiClient.recordMathLabPracticeSafe(childId, {
          skillId: "toddler_sort",
          correct: true,
          detailNote: theme.id,
        });
      } else {
        playSuccessChime();
        setItemIdx(nextIdx);
        setFeedback(`放对啦！${currentItem.name}进篮子啰！`);
        void speakText(`放对啦，${currentItem.name}回家啰！`, "zh-CN");
      }
    } else {
      playGentleNudge();
      setFeedbackTone("retry");
      const targetName = currentItem.bucket === "left" ? theme.leftLabel : theme.rightLabel;
      const msg = `再看看哦，${currentItem.name}应该去【${targetName}】的篮子里！`;
      setFeedback(msg);
      void speakText(msg, "zh-CN");
    }
  };

  return (
    <div className="flex flex-col items-center gap-5">
      <div className="flex flex-wrap items-center justify-center gap-2">
        {SORT_THEMES.map((t, idx) => (
          <button
            key={t.id}
            type="button"
            onClick={() => switchTheme(idx)}
            className={`rounded-full border-2 border-[#2B241E] px-4 py-1.5 text-xs font-extrabold sm:text-sm ${
              themeIdx === idx ? "bg-[#F6D58E]" : "bg-[#FFFDF8]"
            }`}
          >
            {t.title}
          </button>
        ))}
        <button
          type="button"
          aria-label="再听一遍"
          onClick={() => void speakText(theme.voicePrompt, "zh-CN")}
          className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-[#2B241E] bg-[#FEF6E0]"
        >
          <Volume2 className="h-4 w-4" />
        </button>
      </div>

      {/* Center item to classify */}
      <div className="flex min-h-[160px] w-full max-w-md flex-col items-center justify-center rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] p-5 text-center shadow-sm">
        {done ? (
          <div className="animate-pop flex flex-col items-center gap-3">
            <span className="text-2xl font-extrabold text-[#388660]">🎉 分类小达人通关！</span>
            <button
              type="button"
              onClick={() => switchTheme((themeIdx + 1) % SORT_THEMES.length)}
              className="rounded-full border-2 border-[#2B241E] bg-[#D96B43] px-7 py-3 text-base font-extrabold text-white"
            >
              玩下一组分类游戏 →
            </button>
          </div>
        ) : (
          currentItem && (
            <div key={`${theme.id}-${itemIdx}`} className="animate-pop flex flex-col items-center gap-2">
              <span className="rounded-full bg-[#FAF6EE] px-3 py-0.5 text-xs font-extrabold text-[#68594B]">
                第 {itemIdx + 1} / {theme.items.length} 个宝贝
              </span>
              <TokenIllustration iconKey={currentItem.icon} size={104} />
              <span className="text-xl font-extrabold text-[#2B241E]">{currentItem.name}</span>
            </div>
          )
        )}
      </div>

      {/* Two huge tactile baskets */}
      <div className="grid w-full max-w-xl grid-cols-2 gap-4">
        <button
          type="button"
          disabled={done}
          onClick={() => handlePutBucket("left")}
          className={`flex min-h-[168px] flex-col items-center justify-between gap-2 rounded-3xl border-2 p-4 shadow-sm transition hover:-translate-y-1 active:scale-95 ${theme.leftBg}`}
        >
          <div className="flex items-center gap-2">
            <TokenIllustration iconKey={theme.leftIcon} size={38} />
            <span className="text-base font-extrabold text-[#2B241E] sm:text-lg">
              {theme.leftLabel}
            </span>
          </div>
          <div className="flex flex-wrap justify-center gap-1.5">
            {leftBag.map((ic, i) => (
              <TokenIllustration key={`lb-${i}`} iconKey={ic} size={34} />
            ))}
          </div>
          <span className="rounded-full bg-white px-4 py-1 text-xs font-extrabold text-[#2B241E]">
            放进左篮子
          </span>
        </button>

        <button
          type="button"
          disabled={done}
          onClick={() => handlePutBucket("right")}
          className={`flex min-h-[168px] flex-col items-center justify-between gap-2 rounded-3xl border-2 p-4 shadow-sm transition hover:-translate-y-1 active:scale-95 ${theme.rightBg}`}
        >
          <div className="flex items-center gap-2">
            <TokenIllustration iconKey={theme.rightIcon} size={38} />
            <span className="text-base font-extrabold text-[#2B241E] sm:text-lg">
              {theme.rightLabel}
            </span>
          </div>
          <div className="flex flex-wrap justify-center gap-1.5">
            {rightBag.map((ic, i) => (
              <TokenIllustration key={`rb-${i}`} iconKey={ic} size={34} />
            ))}
          </div>
          <span className="rounded-full bg-white px-4 py-1 text-xs font-extrabold text-[#2B241E]">
            放进右篮子
          </span>
        </button>
      </div>

      {feedback && (
        <div
          className={`animate-pop flex items-center gap-2 rounded-2xl px-5 py-3 text-center text-sm font-extrabold ${
            feedbackTone === "ok"
              ? "bg-[#EBF7F0] text-[#225C3E]"
              : "bg-[#FFF5EE] text-[#D96B43]"
          }`}
        >
          <Sparkles
            className={`h-4 w-4 shrink-0 ${
              feedbackTone === "ok" ? "text-[#388660]" : "text-[#D96B43]"
            }`}
          />
          <span>{feedback}</span>
        </div>
      )}
    </div>
  );
}
