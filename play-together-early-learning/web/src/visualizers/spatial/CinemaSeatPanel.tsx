import { Film, Volume2 } from "lucide-react";
import { type ReactElement, useCallback, useEffect, useState } from "react";
import { apiClient } from "../../services/apiClient";
import { speakText } from "../../speech/speechBridge";
import { playGentleNudge, playSuccessChime, playTapPop } from "../../speech/soundEffects";
import { TokenIllustration } from "../SvgIcons";

interface Props {
  childId: string;
  onStarEarned: () => void;
  onFeedback: (msg: string, ok: boolean) => void;
}

const ROWS = 3;
const COLS = 4;

function nextSeat(prev?: string): { row: number; col: number } {
  for (let i = 0; i < 8; i += 1) {
    const row = Math.floor(Math.random() * ROWS) + 1;
    const col = Math.floor(Math.random() * COLS) + 1;
    if (`${row}-${col}` !== prev) return { row, col };
  }
  return { row: 2, col: 3 };
}

export function CinemaSeatPanel({ childId, onStarEarned, onFeedback }: Props): ReactElement {
  const [target, setTarget] = useState<{ row: number; col: number }>(() => nextSeat());
  const [picked, setPicked] = useState<string | null>(null);
  const [wrongCount, setWrongCount] = useState(0);
  const [solved, setSolved] = useState(false);

  const prompt = `小电影院检票啦！请帮小熊找到【第 ${target.row} 排 · 左边第 ${target.col} 个】座位！`;

  const startNext = useCallback(() => {
    const n = nextSeat(`${target.row}-${target.col}`);
    setTarget(n);
    setPicked(null);
    setWrongCount(0);
    setSolved(false);
    onFeedback("", true);
    void speakText(`请帮小熊找到第 ${n.row} 排，左边第 ${n.col} 个座位！`, "zh-CN");
  }, [target, onFeedback]);

  useEffect(() => {
    void speakText(prompt, "zh-CN");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSeat = (row: number, col: number) => {
    if (solved) return;
    const key = `${row}-${col}`;
    setPicked(key);
    const attemptNumber = wrongCount + 1;
    if (row === target.row && col === target.col) {
      playSuccessChime();
      setSolved(true);
      const msg = `检票成功！正好是第 ${row} 排第 ${col} 个座位，电影马上开始啦！`;
      onFeedback(msg, true);
      onStarEarned();
      void speakText(msg, "zh-CN");
      apiClient.recordMathLabPracticeSafe(childId, {
        skillId: "ordinal_queue",
        correct: true,
        attemptNumber,
        detailNote: `cinema_${row}_${col}`,
      });
    } else {
      playGentleNudge();
      setWrongCount(attemptNumber);
      const hint =
        row !== target.row
          ? `你点的是第 ${row} 排哦，要找的是【第 ${target.row} 排】！`
          : `排对啦！再从左边数到第 ${target.col} 个座位（你点了第 ${col} 个）！`;
      onFeedback(hint, false);
      void speakText(hint, "zh-CN");
      apiClient.recordMathLabPracticeSafe(childId, {
        skillId: "ordinal_queue",
        correct: false,
        attemptNumber,
        detailNote: `miss_cinema_${row}_${col}`,
      });
    }
  };

  return (
    <div className="flex w-full flex-col items-center gap-4 rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] p-5">
      <div className="flex items-center gap-2 text-center">
        <Film className="h-5 w-5 text-[#D96B43]" />
        <p className="text-base font-extrabold text-[#2B241E]">{prompt}</p>
        <button type="button" aria-label="再听一遍" onClick={() => void speakText(prompt, "zh-CN")} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 border-[#2B241E] bg-[#F6D58E]">
          <Volume2 className="h-4 w-4" />
        </button>
      </div>

      <div className="w-full max-w-md rounded-xl border-2 border-[#2B241E] bg-[#2B241E] py-1.5 text-center text-xs font-extrabold tracking-widest text-[#F6D58E]">
        🎬 前方银幕 SCREEN
      </div>

      <div className="flex w-full max-w-md flex-col gap-2.5">
        {Array.from({ length: ROWS }, (_, rIdx) => {
          const row = rIdx + 1;
          return (
            <div key={row} className="flex items-center gap-2">
              <span className="w-12 shrink-0 text-xs font-extrabold text-[#68594B]">第 {row} 排</span>
              <div className="grid flex-1 grid-cols-4 gap-2">
                {Array.from({ length: COLS }, (_, cIdx) => {
                  const col = cIdx + 1;
                  const key = `${row}-${col}`;
                  const isTarget = solved && row === target.row && col === target.col;
                  const isWrong = picked === key && !isTarget;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => handleSeat(row, col)}
                      className={`flex h-14 flex-col items-center justify-center rounded-2xl border-2 transition active:scale-95 ${
                        isTarget
                          ? "scale-105 border-[#388660] bg-[#EBF7F0]"
                          : isWrong
                            ? "animate-shake border-[#D96B43] bg-[#FFF5EE]"
                            : "border-[#2B241E]/25 bg-[#FAF6EE] hover:border-[#2B241E] hover:bg-[#FEF6E0]"
                      }`}
                    >
                      {isTarget ? (
                        <TokenIllustration iconKey="bear" size={34} />
                      ) : (
                        <span className="text-xs font-extrabold text-[#68594B]">{row}-{col}</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {solved && (
        <button type="button" onClick={() => { playTapPop(); startNext(); }} className="animate-pop rounded-full border-2 border-[#2B241E] bg-[#D96B43] px-7 py-2.5 text-base font-extrabold text-white">
          下一张电影票 →
        </button>
      )}
    </div>
  );
}
