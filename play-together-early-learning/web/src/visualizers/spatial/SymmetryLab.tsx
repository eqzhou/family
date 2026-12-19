import { Eye, Paintbrush, RotateCcw, Sparkles, Volume2 } from "lucide-react";
import { type ReactElement, useEffect, useState } from "react";
import { apiClient } from "../../services/apiClient";
import { speakText, stopSpeaking } from "../../speech/speechBridge";
import { playFanfare, playGentleNudge, playMarimbaStep, playTapPop } from "../../speech/soundEffects";
import { MirrorFreeDrawCanvas } from "./MirrorFreeDrawCanvas";
import {
  loadSymmetryBadges,
  saveSymmetryBadges,
  SYMMETRY_TEMPLATES,
  type SymmetryTemplate,
} from "./symmetryTemplates";

interface Props {
  childId: string;
  onStarEarned: () => void;
}

function emptyPaintGrid(tpl: SymmetryTemplate): number[][] {
  return Array.from({ length: tpl.grid.length }, () => Array.from({ length: tpl.grid[0].length }, () => 0));
}

export function SymmetryLab({ childId, onStarEarned }: Props): ReactElement {
  const [tab, setTab] = useState<"puzzle" | "freedraw">("puzzle");
  const [tplIdx, setTplIdx] = useState(0);
  const [badges, setBadges] = useState<string[]>(() => loadSymmetryBadges(childId));
  const [activeBrush, setActiveBrush] = useState<1 | 2>(1);
  const [painted, setPainted] = useState<number[][]>(() => emptyPaintGrid(SYMMETRY_TEMPLATES[0]));
  const [showHint, setShowHint] = useState(false);
  const [wrongCount, setWrongCount] = useState(0);
  const [solved, setSolved] = useState(false);
  const [isErrorTip, setIsErrorTip] = useState(false);
  const [feedback, setFeedback] = useState("中间虚线是魔法镜子！照着参考图在另一边点出对称图案！");

  const tpl = SYMMETRY_TEMPLATES[tplIdx] ?? SYMMETRY_TEMPLATES[0];
  const rows = tpl.grid.length;
  const cols = tpl.grid[0].length;
  const requireColorMatch = tpl.level === 2;

  useEffect(() => {
    setBadges(loadSymmetryBadges(childId));
  }, [childId]);

  useEffect(() => {
    if (tab === "puzzle") {
      void speakText(`我们来画${tpl.title.replace(/^[^\u4e00-\u9fa5]+/, "")}！`, "zh-CN");
    }
    return () => stopSpeaking();
  }, [tpl.title, tab]);

  const selectTemplate = (idx: number) => {
    playTapPop();
    const nextTpl = SYMMETRY_TEMPLATES[idx] ?? SYMMETRY_TEMPLATES[0];
    setTplIdx(idx);
    setPainted(emptyPaintGrid(nextTpl));
    setActiveBrush(1);
    setShowHint(false);
    setWrongCount(0);
    setSolved(false);
    setIsErrorTip(false);
    setFeedback(nextTpl.axis === "horizontal" ? "水面像镜子！照着上面画出下面倒影吧！" : "照着镜子左边，在右边画出对称另一半！");
  };

  const mirrorExpectedVal = (r: number, c: number): number =>
    tpl.axis === "vertical" ? tpl.grid[r]?.[cols - 1 - c] ?? 0 : tpl.grid[rows - 1 - r]?.[c] ?? 0;

  const handleToggleCell = (r: number, c: number) => {
    if (solved) return;
    const expected = mirrorExpectedVal(r, c);
    const cur = painted[r]?.[c] ?? 0;
    const nextVal = cur === activeBrush ? 0 : requireColorMatch ? activeBrush : cur > 0 ? 0 : 1;
    const next = painted.map((row, ri) => (ri === r ? row.map((v, ci) => (ci === c ? nextVal : v)) : row));
    setPainted(next);

    if (nextVal > 0) {
      const ok = requireColorMatch ? nextVal === expected : expected > 0;
      if (ok) {
        playMarimbaStep(r + c);
        setIsErrorTip(false);
      } else {
        playGentleNudge();
        const nw = wrongCount + 1;
        setWrongCount(nw);
        setIsErrorTip(true);
        setFeedback(expected === 0 ? "咦，镜子另一侧这里空着哦，再点一下擦掉！" : "颜色和镜子另一边不一样哦，切换画笔再点一下！");
        apiClient.recordMathLabPracticeSafe(childId, { skillId: "symmetry_mirror", correct: false, attemptNumber: nw, detailNote: `miss_${tpl.id}_${r}_${c}` });
      }
    } else {
      playTapPop();
      setIsErrorTip(false);
    }

    let allMatch = true;
    for (let rr = 0; rr < rows; rr += 1) {
      for (let cc = 0; cc < cols; cc += 1) {
        const exp = mirrorExpectedVal(rr, cc);
        const got = next[rr]?.[cc] ?? 0;
        const cellOk = requireColorMatch ? got === exp : (got > 0) === (exp > 0);
        if (!cellOk) {
          allMatch = false;
          break;
        }
      }
      if (!allMatch) break;
    }

    if (allMatch) {
      playFanfare();
      setSolved(true);
      const updatedBadges = Array.from(new Set([...badges, tpl.id]));
      setBadges(updatedBadges);
      saveSymmetryBadges(childId, updatedBadges);
      const msg = `完美对称！点亮【${tpl.title.replace(/^[^\u4e00-\u9fa5]+/, "")}】徽章（已收集 ${updatedBadges.length}/${SYMMETRY_TEMPLATES.length}）！`;
      setFeedback(msg);
      onStarEarned();
      void speakText(msg, "zh-CN");
      apiClient.recordMathLabPracticeSafe(childId, { skillId: "symmetry_mirror", correct: true, attemptNumber: wrongCount + 1, detailNote: tpl.id });
    }
  };

  const cellSize = cols >= 4 || tpl.axis === "horizontal" ? "h-8 w-8 sm:h-11 sm:w-11" : "h-9 w-9 sm:h-12 sm:w-12";
  const colorFor = (v: number) => (v === 1 ? tpl.colorHex : v === 2 ? tpl.accentHex : "#FAF6EE");

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="flex flex-wrap items-center justify-center gap-2">
        <button type="button" onClick={() => { playTapPop(); setTab("puzzle"); }} className={`rounded-full border-2 border-[#2B241E] px-4 py-1.5 text-xs font-extrabold ${tab === "puzzle" ? "bg-[#F6D58E]" : "bg-[#FFFDF8]"}`}>
          分级对称拼画（{badges.length}/{SYMMETRY_TEMPLATES.length}）
        </button>
        <button type="button" onClick={() => { playTapPop(); setTab("freedraw"); }} className={`inline-flex items-center gap-1 rounded-full border-2 border-[#2B241E] px-4 py-1.5 text-xs font-extrabold ${tab === "freedraw" ? "bg-[#F6D58E]" : "bg-[#FFFDF8]"}`}>
          <Paintbrush className="h-3.5 w-3.5" /> 魔法镜像自由画板
        </button>
      </div>

      {tab === "freedraw" ? (
        <MirrorFreeDrawCanvas onSaveNotice={(msg) => { setIsErrorTip(false); setFeedback(msg); }} />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-center gap-1.5">
            {SYMMETRY_TEMPLATES.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onClick={() => selectTemplate(idx)}
                className={`rounded-full border px-2.5 py-1 text-[11px] font-extrabold sm:text-xs ${
                  tplIdx === idx ? "border-[#2B241E] bg-[#F6D58E]" : badges.includes(item.id) ? "border-[#388660] bg-[#EBF7F0] text-[#225C3E]" : "border-[#2B241E]/25 bg-[#FFFDF8]"
                }`}
              >
                L{item.level} {item.title}{badges.includes(item.id) ? " ✓" : ""}
              </button>
            ))}
          </div>

          <div className="flex w-full flex-col items-center gap-4 rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] p-4 sm:p-6">
            {requireColorMatch && (
              <div className="flex items-center gap-2 text-xs font-extrabold">
                <span>选画笔颜色：</span>
                {([1, 2] as const).map((b) => (
                  <button
                    key={b}
                    type="button"
                    onClick={() => { playTapPop(); setActiveBrush(b); }}
                    className={`inline-flex items-center gap-1.5 rounded-full border-2 px-3 py-1 ${activeBrush === b ? "border-[#2B241E] ring-2 ring-[#F6D58E]" : "border-[#2B241E]/25"}`}
                  >
                    <span className="size-4 rounded-full border border-[#2B241E]/40" style={{ backgroundColor: colorFor(b) }} />
                    {b === 1 ? "主色" : "点缀色"}
                  </button>
                ))}
              </div>
            )}

            <div className={tpl.axis === "horizontal" ? "flex flex-col items-center gap-2" : "flex items-stretch gap-2"}>
              <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
                {tpl.grid.map((row, r) => row.map((v, c) => (
                  <div key={`ref-${r}-${c}`} className={`${cellSize} rounded-lg border border-[#2B241E]/20`} style={{ backgroundColor: colorFor(v) }} />
                )))}
              </div>

              {tpl.axis === "horizontal" ? (
                <div className="flex w-full items-center gap-2">
                  <div className="h-0 flex-1 border-t-4 border-dashed border-[#2F72B0]" />
                  <span className="text-[10px] font-extrabold text-[#2F72B0]">水面镜</span>
                  <div className="h-0 flex-1 border-t-4 border-dashed border-[#2F72B0]" />
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center px-0.5">
                  <div className="h-full w-0 border-l-4 border-dashed border-[#D96B43]" />
                </div>
              )}

              <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
                {Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => {
                  const exp = mirrorExpectedVal(r, c);
                  const val = painted[r]?.[c] ?? 0;
                  const fill = val === 0 ? undefined : requireColorMatch ? colorFor(val) : exp > 0 ? colorFor(exp) : "#B8AA99";
                  return (
                    <button
                      key={`p-${r}-${c}`}
                      type="button"
                      onClick={() => handleToggleCell(r, c)}
                      className={`${cellSize} rounded-lg border-2 transition active:scale-90 ${
                        val > 0 ? "border-[#2B241E]" : showHint && exp > 0 ? "border-dashed border-[#D96B43] bg-[#FEF6E0]" : "border-dashed border-[#2B241E]/25 bg-[#FAF6EE]"
                      }`}
                      style={fill ? { backgroundColor: fill } : undefined}
                      aria-label={`对称格子 ${r + 1}-${c + 1}`}
                    />
                  );
                }))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2.5">
              {!solved ? (
                <>
                  <button type="button" onClick={() => setShowHint((v) => !v)} className="inline-flex items-center gap-1 rounded-full border-2 border-[#2B241E] bg-[#F6D58E] px-4 py-2 text-xs font-extrabold">
                    <Eye className="h-4 w-4" /> {showHint ? "隐藏提示" : "镜子虚影提示"}
                  </button>
                  <button type="button" onClick={() => { setPainted(emptyPaintGrid(tpl)); setIsErrorTip(false); }} className="inline-flex items-center gap-1 rounded-full border border-[#2B241E]/30 bg-[#FAF6EE] px-4 py-2 text-xs font-bold">
                    <RotateCcw className="h-4 w-4" /> 重画
                  </button>
                  <button type="button" aria-label="听提示" onClick={() => void speakText("照着参考图案在镜子另一边点出对称格子！", "zh-CN")} className="flex h-9 w-9 items-center justify-center rounded-full border border-[#2B241E]/30 bg-[#FEF6E0]">
                    <Volume2 className="h-4 w-4" />
                  </button>
                </>
              ) : (
                <button type="button" onClick={() => selectTemplate((tplIdx + 1) % SYMMETRY_TEMPLATES.length)} className="animate-pop rounded-full border-2 border-[#2B241E] bg-[#388660] px-7 py-2.5 text-base font-extrabold text-white">
                  画下一幅对称画 →
                </button>
              )}
            </div>
          </div>
        </>
      )}

      <div className={`flex items-center gap-2 rounded-2xl px-5 py-3 text-center text-sm font-extrabold ${solved ? "bg-[#EBF7F0] text-[#388660]" : isErrorTip ? "bg-[#FFF5EE] text-[#D96B43]" : "bg-[#FEF6E0] text-[#2B241E]"}`}>
        <Sparkles className="h-4 w-4 shrink-0" />
        <span>{feedback}</span>
      </div>
    </div>
  );
}
