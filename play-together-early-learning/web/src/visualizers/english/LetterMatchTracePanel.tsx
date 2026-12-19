import { Eraser, Sparkles, Volume2 } from "lucide-react";
import { type PointerEvent as ReactPointerEvent, type ReactElement, useEffect, useRef, useState } from "react";
import { LETTER_PHONICS_26, type LetterPhonicsItem } from "../../data/phonicsCatalog";
import { speakText } from "../../speech/speechBridge";
import { playGentleNudge, playSuccessChime, playTapPop } from "../../speech/soundEffects";

interface Props {
  onMatchSolved: (letter: string) => void;
}

function buildCaseRound(exclude?: string): {
  target: LetterPhonicsItem;
  choices: LetterPhonicsItem[];
} {
  const pool = LETTER_PHONICS_26.filter((i) => i.letter !== exclude);
  const shuffled = [...pool].sort(() => Math.random() - 0.5);
  const target = shuffled[0] ?? LETTER_PHONICS_26[0];
  const distractors = LETTER_PHONICS_26.filter((i) => i.letter !== target.letter)
    .sort(() => Math.random() - 0.5)
    .slice(0, 3);
  return { target, choices: [target, ...distractors].sort(() => Math.random() - 0.5) };
}

export function LetterMatchTracePanel({ onMatchSolved }: Props): ReactElement {
  const [round, setRound] = useState(() => buildCaseRound());
  const [solved, setSolved] = useState(false);
  const [wrong, setWrong] = useState<string | null>(null);
  const [traceChar, setTraceChar] = useState(round.target.letter.toUpperCase());
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);

  const drawGuide = (ch: string) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = "#E5DCCB";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(16, canvas.height / 2);
    ctx.lineTo(canvas.width - 16, canvas.height / 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.font = "800 118px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#EDE4D3";
    ctx.fillText(ch, canvas.width / 2, canvas.height / 2 + 4);
  };

  useEffect(() => {
    drawGuide(traceChar);
  }, [traceChar]);

  const getPoint = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * e.currentTarget.width,
      y: ((e.clientY - rect.top) / rect.height) * e.currentTarget.height,
    };
  };

  const handleDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    drawingRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getPoint(e);
    ctx.strokeStyle = "#D96B43";
    ctx.lineWidth = 10;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
  };

  const handleMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    const pt = getPoint(e);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  };

  const handleUp = () => {
    drawingRef.current = false;
  };

  const handlePick = (item: LetterPhonicsItem) => {
    if (solved) return;
    if (item.letter === round.target.letter) {
      playSuccessChime();
      setSolved(true);
      setWrong(null);
      setTraceChar(item.letter.toUpperCase());
      onMatchSolved(item.letter);
      void speakText(`Great match! ${item.chantTts}`, "en-US", { style: "phonics_clear" });
    } else {
      playGentleNudge();
      setWrong(item.letter);
    }
  };

  return (
    <div className="grid w-full gap-4 md:grid-cols-2">
      <div className="flex flex-col items-center gap-4 rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] p-5">
        <span className="rounded-full bg-[#FEF6E0] px-3.5 py-1 text-xs font-extrabold text-[#7D520A]">
          大小写配对 · 找到小写好朋友
        </span>
        <button
          type="button"
          onClick={() => void speakText(round.target.chantTts, "en-US", { style: "phonics_clear" })}
          className="flex h-24 w-24 items-center justify-center rounded-3xl border-2 border-[#2B241E] bg-[#F6D58E] text-5xl font-extrabold text-[#2B241E] shadow-sm"
        >
          {round.target.letter.toUpperCase()}
        </button>
        <div className="grid w-full grid-cols-4 gap-2.5">
          {round.choices.map((ch) => {
            const isRight = solved && ch.letter === round.target.letter;
            const isWrong = wrong === ch.letter;
            return (
              <button
                key={ch.letter}
                type="button"
                disabled={solved}
                onClick={() => handlePick(ch)}
                className={`flex h-16 items-center justify-center rounded-2xl border-2 text-3xl font-extrabold transition ${
                  isRight
                    ? "border-[#388660] bg-[#388660] text-white"
                    : isWrong
                      ? "animate-shake border-[#D96B43] bg-[#FFF5EE] text-[#D96B43]"
                      : "border-[#2B241E] bg-[#FAF6EE] hover:bg-[#F6D58E]"
                }`}
              >
                {ch.letter}
              </button>
            );
          })}
        </div>
        {solved && (
          <button
            type="button"
            onClick={() => {
              playTapPop();
              const next = buildCaseRound(round.target.letter);
              setRound(next);
              setSolved(false);
              setWrong(null);
              setTraceChar(next.target.letter.toUpperCase());
            }}
            className="animate-pop inline-flex items-center gap-1.5 rounded-full border-2 border-[#2B241E] bg-[#D96B43] px-6 py-2 text-sm font-extrabold text-white"
          >
            <Sparkles className="h-4 w-4" /> 下一组配对 →
          </button>
        )}
      </div>

      <div className="flex flex-col items-center gap-3 rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] p-5">
        <div className="flex w-full items-center justify-between gap-2">
          <span className="rounded-full bg-[#EBF7F0] px-3 py-1 text-xs font-extrabold text-[#225C3E]">
            手指描红小画板
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setTraceChar(round.target.letter.toUpperCase())}
              className={`rounded-lg border px-2.5 py-0.5 text-xs font-extrabold ${
                traceChar === round.target.letter.toUpperCase()
                  ? "border-[#2B241E] bg-[#F6D58E]"
                  : "border-[#2B241E]/25 bg-white"
              }`}
            >
              大写 {round.target.letter.toUpperCase()}
            </button>
            <button
              type="button"
              onClick={() => setTraceChar(round.target.letter)}
              className={`rounded-lg border px-2.5 py-0.5 text-xs font-extrabold ${
                traceChar === round.target.letter
                  ? "border-[#2B241E] bg-[#F6D58E]"
                  : "border-[#2B241E]/25 bg-white"
              }`}
            >
              小写 {round.target.letter}
            </button>
          </div>
        </div>

        <canvas
          ref={canvasRef}
          width={240}
          height={160}
          onPointerDown={handleDown}
          onPointerMove={handleMove}
          onPointerUp={handleUp}
          onPointerCancel={handleUp}
          className="h-40 w-60 touch-none rounded-2xl border-2 border-dashed border-[#2B241E]/35 bg-[#FAF6EE]"
        />

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              playTapPop();
              void speakText(round.target.chantTts, "en-US", { style: "phonics_clear" });
            }}
            className="inline-flex items-center gap-1 rounded-full border border-[#2B241E]/25 bg-[#F6D58E] px-3.5 py-1.5 text-xs font-extrabold"
          >
            <Volume2 className="h-3.5 w-3.5" /> 听读音
          </button>
          <button
            type="button"
            onClick={() => {
              playTapPop();
              drawGuide(traceChar);
            }}
            className="inline-flex items-center gap-1 rounded-full border border-[#2B241E]/25 bg-white px-3.5 py-1.5 text-xs font-extrabold"
          >
            <Eraser className="h-3.5 w-3.5" /> 重写
          </button>
        </div>
      </div>
    </div>
  );
}
