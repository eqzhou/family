import { CheckCircle2, Clock, Eye, Sparkles, Volume2 } from "lucide-react";
import { type ReactElement, useCallback, useEffect, useState } from "react";
import { apiClient } from "../../services/apiClient";
import { speakText, stopSpeaking } from "../../speech/speechBridge";
import {
  playGentleNudge,
  playMarimbaStep,
  playSuccessChime,
  playTapPop,
} from "../../speech/soundEffects";
import { ClockFaceSvg } from "./ClockFaceSvg";

interface Props {
  childId: string;
  onStarEarned: () => void;
}

interface TimeSpec {
  hour: number; // 1..12
  minute: 0 | 30;
  storyZh: string;
}

const DAILY_STORIES: Array<{ hour: number; minute: 0 | 30; storyZh: string }> = [
  { hour: 7, minute: 0, storyZh: "小兔子早上起床刷牙" },
  { hour: 8, minute: 30, storyZh: "背上小书包出发去游乐园" },
  { hour: 10, minute: 0, storyZh: "上午吃甜甜的草莓点心" },
  { hour: 12, minute: 0, storyZh: "香喷喷的午饭时间到" },
  { hour: 1, minute: 30, storyZh: "和小熊一起盖被子午睡" },
  { hour: 3, minute: 30, storyZh: "去公园荡秋千滑滑梯" },
  { hour: 6, minute: 0, storyZh: "全家人一起吃晚饭" },
  { hour: 8, minute: 0, storyZh: "听完睡前绘本准备睡觉" },
  { hour: 9, minute: 30, storyZh: "晚安月亮挂上天空" },
];

function formatTimeZh(hour: number, minute: 0 | 30): string {
  return minute === 0 ? `${hour} 点整` : `${hour} 点半`;
}

function formatDigital(hour: number, minute: 0 | 30): string {
  return `${hour}:${minute === 0 ? "00" : "30"}`;
}

function randomTimeChallenge(excludeStory?: string): TimeSpec {
  const pool = DAILY_STORIES.filter((item) => item.storyZh !== excludeStory);
  return pool[Math.floor(Math.random() * pool.length)] ?? DAILY_STORIES[0];
}

export function ClockLab({ childId, onStarEarned }: Props): ReactElement {
  const [mode, setMode] = useState<"set" | "read">("set");
  const [target, setTarget] = useState<TimeSpec>(() => randomTimeChallenge());
  const [dialHour, setDialHour] = useState<number>(12);
  const [dialMinute, setDialMinute] = useState<0 | 30>(0);
  const [solved, setSolved] = useState(false);
  const [feedback, setFeedback] = useState("");

  const startNext = useCallback(
    (nextMode: "set" | "read", prevStory?: string) => {
      const t = randomTimeChallenge(prevStory);
      setTarget(t);
      setDialHour(t.hour === 12 && t.minute === 0 ? 6 : 12);
      setDialMinute(0);
      setSolved(false);
      setFeedback("");
      const prompt =
        nextMode === "set"
          ? `${t.storyZh}啦！请把小闹钟拨到 ${formatTimeZh(t.hour, t.minute)}！`
          : "看看红短针和蓝长针指在哪里，现在小闹钟是几点啦？";
      void speakText(prompt, "zh-CN");
    },
    [],
  );

  useEffect(() => {
    startNext(mode);
    return () => stopSpeaking();
  }, [mode, startNext]);

  const handleCheckSet = () => {
    if (solved) return;
    if (dialHour === target.hour && dialMinute === target.minute) {
      playSuccessChime();
      setSolved(true);
      const msg = `拨得太准啦！红短针指着 ${target.hour}，蓝长针指着 ${target.minute === 0 ? "12（整点）" : "6（半点）"}，正好是 ${formatTimeZh(target.hour, target.minute)}！`;
      setFeedback(msg);
      onStarEarned();
      void speakText(msg, "zh-CN");
      apiClient.recordMathLabPracticeSafe(childId, {
        skillId: "clock_time",
        correct: true,
        detailNote: `set ${formatDigital(target.hour, target.minute)}`,
      });
    } else {
      playGentleNudge();
      const hint =
        dialMinute !== target.minute
          ? `蓝色的长分针还没对准哦！${target.minute === 0 ? "整点时蓝长针指着 12" : "半点时蓝长针指着 6"}！`
          : `红色的短时针要指着 ${target.hour}（点钟盘上的数字 ${target.hour} 就能拨过去）！`;
      setFeedback(hint);
      void speakText(hint, "zh-CN");
    }
  };

  const altMinute: 0 | 30 = target.minute === 0 ? 30 : 0;
  const readChoices: Array<{ hour: number; minute: 0 | 30 }> = (
    [
      { hour: target.hour, minute: target.minute },
      { hour: target.hour, minute: altMinute },
      { hour: target.hour === 12 ? 1 : target.hour + 1, minute: target.minute },
    ] as Array<{ hour: number; minute: 0 | 30 }>
  ).sort((a, b) => a.hour * 60 + a.minute - (b.hour * 60 + b.minute));

  const handlePickRead = (choice: { hour: number; minute: 0 | 30 }) => {
    if (solved) return;
    if (choice.hour === target.hour && choice.minute === target.minute) {
      playSuccessChime();
      setSolved(true);
      const msg = `认表小能手！现在正好是 ${formatTimeZh(target.hour, target.minute)}！`;
      setFeedback(msg);
      onStarEarned();
      void speakText(msg, "zh-CN");
      apiClient.recordMathLabPracticeSafe(childId, {
        skillId: "clock_time",
        correct: true,
        detailNote: `read ${formatDigital(target.hour, target.minute)}`,
      });
    } else {
      playGentleNudge();
      const hint = "记住小口诀：短红针看几点，长蓝针指 12 是整点、指 6 是半点！";
      setFeedback(hint);
      void speakText(hint, "zh-CN");
    }
  };

  const displayHour = mode === "set" ? dialHour : target.hour;
  const displayMin = mode === "set" ? dialMinute : target.minute;

  return (
    <div className="flex flex-col items-center gap-5">
      <div className="flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          onClick={() => {
            playTapPop();
            setMode("set");
          }}
          className={`tactile-btn inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-extrabold sm:text-sm ${
            mode === "set"
              ? "border-[#2B241E] bg-[#F6D58E] text-[#2B241E]"
              : "border-[#2B241E]/22 bg-[#FFFDF8] text-[#68594B]"
          }`}
        >
          <Clock className="h-4 w-4 text-[#D96B43]" /> 动手拨小闹钟
        </button>
        <button
          type="button"
          onClick={() => {
            playTapPop();
            setMode("read");
          }}
          className={`tactile-btn inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-extrabold sm:text-sm ${
            mode === "read"
              ? "border-[#2B241E] bg-[#F6D58E] text-[#2B241E]"
              : "border-[#2B241E]/22 bg-[#FFFDF8] text-[#68594B]"
          }`}
        >
          <Eye className="h-4 w-4 text-[#2F72B0]" /> 看钟面猜几点
        </button>
      </div>

      <div className="flex w-full flex-col items-center gap-4 rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] p-5 sm:p-6">
        <div className="flex items-center justify-center gap-2.5 text-center">
          <Clock className="h-5 w-5 text-[#D96B43]" />
          <p className="text-base font-extrabold text-[#2B241E] sm:text-lg">
            {mode === "set"
              ? `${target.storyZh}：请拨到【${formatTimeZh(target.hour, target.minute)}】`
              : "看看表盘，现在是几点啦？"}
          </p>
          <button
            type="button"
            aria-label="再听一遍"
            onClick={() =>
              void speakText(
                mode === "set"
                  ? `${target.storyZh}，请把时钟拨到 ${formatTimeZh(target.hour, target.minute)}`
                  : "短红针看几点，长蓝针指12是整点、指6是半点，现在是几点呢？",
                "zh-CN",
              )
            }
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 border-[#2B241E] bg-[#F6D58E]"
          >
            <Volume2 className="h-4 w-4" />
          </button>
        </div>

        <ClockFaceSvg
          hour={displayHour}
          minute={displayMin}
          highlightHour={mode === "set" || solved}
          onPickHour={
            mode === "set" && !solved
              ? (h) => {
                  playMarimbaStep(h);
                  setDialHour(h);
                }
              : undefined
          }
        />

        <div className="flex items-center gap-3 text-xs font-extrabold">
          <span className="rounded-full bg-[#FFF5EE] px-3 py-1 text-[#D96B43]">
            红短针 = 时针
          </span>
          <span className="rounded-full bg-[#EBF3FA] px-3 py-1 text-[#2F72B0]">
            蓝长针 = 分针（12整点 / 6半点）
          </span>
        </div>

        {mode === "set" ? (
          <>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                disabled={solved}
                onClick={() => {
                  const next = dialHour === 1 ? 12 : dialHour - 1;
                  playMarimbaStep(next);
                  setDialHour(next);
                }}
                className="rounded-2xl border-2 border-[#2B241E] bg-[#FAF6EE] px-4 py-2 text-sm font-extrabold"
              >
                时针 -1
              </button>
              <span className="rounded-2xl bg-[#F3EAD8] px-4 py-2 text-xl font-extrabold text-[#2B241E]">
                {formatDigital(dialHour, dialMinute)}
              </span>
              <button
                type="button"
                disabled={solved}
                onClick={() => {
                  const next = dialHour === 12 ? 1 : dialHour + 1;
                  playMarimbaStep(next);
                  setDialHour(next);
                }}
                className="rounded-2xl border-2 border-[#2B241E] bg-[#F6D58E] px-4 py-2 text-sm font-extrabold"
              >
                时针 +1
              </button>
              <button
                type="button"
                disabled={solved}
                onClick={() => {
                  playTapPop();
                  setDialMinute((m) => (m === 0 ? 30 : 0));
                }}
                className="rounded-2xl border-2 border-[#2B241E] bg-[#DCEAF7] px-4 py-2 text-sm font-extrabold text-[#204E7A]"
              >
                {dialMinute === 0 ? "切换为：半点（:30）" : "切换为：整点（:00）"}
              </button>
            </div>

            {!solved ? (
              <button
                type="button"
                onClick={handleCheckSet}
                className="inline-flex items-center gap-2 rounded-full border-2 border-[#2B241E] bg-[#388660] px-7 py-3 text-base font-extrabold text-white"
              >
                <CheckCircle2 className="h-5 w-5" /> 拨好了，检查时间！
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  playTapPop();
                  startNext("set", target.storyZh);
                }}
                className="animate-pop rounded-full border-2 border-[#2B241E] bg-[#D96B43] px-7 py-3 text-base font-extrabold text-white"
              >
                下一个时间故事 →
              </button>
            )}
          </>
        ) : (
          <div className="flex flex-wrap items-center justify-center gap-3">
            {readChoices.map((ch) => {
              const label = formatTimeZh(ch.hour, ch.minute);
              const isTrue = ch.hour === target.hour && ch.minute === target.minute;
              return (
                <button
                  key={label}
                  type="button"
                  disabled={solved}
                  onClick={() => handlePickRead(ch)}
                  className={`rounded-2xl border-2 border-[#2B241E] px-5 py-3 text-lg font-extrabold transition active:scale-95 ${
                    solved && isTrue
                      ? "scale-105 bg-[#388660] text-white"
                      : "bg-[#FFFDF8] hover:bg-[#F6D58E]"
                  }`}
                >
                  {label}（{formatDigital(ch.hour, ch.minute)}）
                </button>
              );
            })}
            {solved && (
              <button
                type="button"
                onClick={() => {
                  playTapPop();
                  startNext("read", target.storyZh);
                }}
                className="animate-pop rounded-full border-2 border-[#2B241E] bg-[#D96B43] px-6 py-3 text-base font-extrabold text-white"
              >
                再猜一题 →
              </button>
            )}
          </div>
        )}
      </div>

      {feedback && (
        <div
          className={`animate-pop flex items-center gap-2 rounded-2xl px-5 py-3 text-center text-sm font-extrabold ${
            solved ? "bg-[#EBF7F0] text-[#388660]" : "bg-[#FFF5EE] text-[#D96B43]"
          }`}
        >
          <Sparkles className="h-4 w-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}
    </div>
  );
}
