import { ArrowRight, Check, CornerDownRight, Mic, RotateCcw, Square, Volume2 } from "lucide-react";
import { useRef, useState } from "react";
import { useVocabReading } from "../../services/useVocabReading";
import { readingGroup } from "../../services/vocabQuiz";
import { getSpeechEpoch, speakText } from "../../speech/speechBridge";
import { playTapPop } from "../../speech/soundEffects";
import type { VocabWallItem } from "../../types/api";
import { VocabPicture } from "./VocabPicture";

interface Props {
  pool: VocabWallItem[];
  onSolvedWord: (word: VocabWallItem, firstTry: boolean, attemptNumber: number) => void;
  onResetFilters: () => void;
  onRest: () => void;
}

const action = "inline-flex min-h-12 items-center justify-center gap-1.5 rounded-2xl px-3 text-sm font-extrabold motion-safe:active:scale-95 disabled:opacity-50 sm:px-5 sm:text-base";
const primary = action + " bg-[#28654C] text-white";
const secondary = action + " bg-[#F3EAD8] text-[#604D34]";

export function VocabSpeakQuiz({ pool, onSolvedWord, onResetFilters, onRest }: Props) {
  const [group, setGroup] = useState(() => readingGroup(pool));
  const [index, setIndex] = useState(0);
  const [skipped, setSkipped] = useState<VocabWallItem[]>([]);
  const [showWord, setShowWord] = useState(false);
  const [audioNotice, setAudioNotice] = useState("");
  const priorAttempts = useRef(new Map<string, number>());
  const { cards } = group;
  const target = cards[index];
  const reading = useVocabReading(target?.word ?? "", attempt => {
    onSolvedWord(target, attempt === 1, attempt);
  });
  const { recording, done, micAvailable } = reading;

  async function demonstrate(item: VocabWallItem) {
    playTapPop();
    setShowWord(true);
    setAudioNotice("");
    const playback = speakText(item.word, "en-US", { speed: 0.8 });
    const epoch = getSpeechEpoch();
    const played = await playback.catch(() => false);
    if (!played && epoch === getSpeechEpoch()) setAudioNotice("声音没播完，可以再点一次。");
  }

  function goTo(deck: VocabWallItem[], next: number) {
    playTapPop();
    setShowWord(false);
    setAudioNotice("");
    setIndex(next);
    const upcoming = deck[next];
    reading.reset(upcoming ? priorAttempts.current.get(upcoming.id) : 0);
  }

  function advance() {
    if (recording || !target) return;
    if (!done) {
      priorAttempts.current.set(target.id, reading.getAttempts());
      setSkipped(previous => [...previous, target]);
    }
    goTo(cards, index + 1);
  }

  // Retrying skipped cards keeps the original attempts, so a retry cannot earn a first-try star.
  function restart(retrySkipped: boolean) {
    const next = retrySkipped ? { ...group, cards: skipped } : readingGroup(pool, group.seenIds);
    if (!retrySkipped) priorAttempts.current.clear();
    setGroup(next);
    setSkipped([]);
    goTo(next.cards, 0);
  }

  if (!cards.length) {
    return (
      <section className="paper-card flex flex-col items-center gap-4 rounded-3xl p-6 text-center">
        <p className="font-extrabold">这组暂时没有图卡，换一组吧。</p>
        <button type="button" onClick={onResetFilters} className={primary}>用全部图卡玩</button>
      </section>
    );
  }

  if (!target) {
    const readCount = cards.length - skipped.length;
    return (
      <section className="paper-card mx-auto flex w-full max-w-2xl flex-col items-center gap-3 rounded-3xl p-3 text-center sm:p-6">
        <h2 role="status" className="text-lg font-extrabold text-[#225C3E]">
          {readCount ? `跟读了 ${readCount} 张` : "这组先放一放"}
          {readCount > 0 && skipped.length > 0 && `，跳过了 ${skipped.length} 张`}
        </h2>
        <p className="text-sm font-semibold text-[#68594B]">点图再听一遍，也可以休息啦。</p>
        <div className="flex w-full justify-center gap-1.5">
          {cards.map(item => {
            const deferred = skipped.includes(item);
            return (
              <button key={item.id} type="button" onClick={() => void demonstrate(item)}
                aria-label={`再听 ${item.word}，${deferred ? "已跳过" : "已跟读"}`}
                className={`flex min-w-0 max-w-28 flex-1 flex-col items-center gap-1 rounded-2xl p-1.5 text-xs font-bold sm:text-sm ${deferred ? "bg-[#FAF1DA] text-[#80511A]" : "bg-[#EAF5EC] text-[#225C3E]"}`}>
                <VocabPicture item={item} size={60} />
                <span lang="en" className="max-w-full [overflow-wrap:anywhere]">{item.word}</span>
                {deferred ? <span>跳过</span> : <Check className="size-4" />}
              </button>
            );
          })}
        </div>
        {audioNotice && <p role="status" className="text-sm font-semibold">{audioNotice}</p>}
        <div className="flex flex-wrap justify-center gap-2">
          <button type="button" onClick={onRest} className={primary}>休息一下</button>
          {skipped.length > 0 && (
            <button type="button" onClick={() => restart(true)} className={secondary}>
              <RotateCcw className="size-4" /> 再练跳过的 {skipped.length} 张
            </button>
          )}
          <button type="button" onClick={pool.length ? () => restart(false) : onResetFilters}
            className={action + " text-[#28654C]"}>
            {pool.length ? "再来一组" : "看看其他图卡"} <ArrowRight className="size-4" />
          </button>
        </div>
      </section>
    );
  }

  const reveal = showWord || done || reading.allowSelf;
  const threeActions = micAvailable && reading.allowSelf && !done && !recording;
  return (
    <section aria-label="看图跟读" className="paper-card mx-auto flex w-full max-w-2xl flex-col gap-2 rounded-[1.75rem] p-3 pt-1 sm:gap-3 sm:p-4">
      <div className="flex min-h-11 items-center justify-between gap-2 px-1">
        <div role="progressbar" aria-label="本组图卡" aria-valuemin={0} aria-valuemax={cards.length}
          aria-valuenow={index + 1} aria-valuetext={`第 ${index + 1} 张，共 ${cards.length} 张`} className="flex items-center gap-2 text-sm font-extrabold text-[#285C45]">
          第 {index + 1} / {cards.length} 张
          <span className="flex gap-1" aria-hidden>
            {cards.map((item, i) => (
              <span key={item.id} className={`h-2 rounded-full ${i === index ? "w-5 bg-[#28654C]" : i > index ? "w-2 bg-[#DFE7D9]" : skipped.includes(item) ? "w-2 bg-[#EFC572]" : "w-2 bg-[#62A27E]"}`} />
            ))}
          </span>
        </div>
        {!done && (
          <button type="button" onClick={advance} disabled={recording}
            className="inline-flex min-h-11 items-center gap-1 rounded-xl px-2 text-sm font-bold text-[#68594B] disabled:opacity-50">
            先跳过 <CornerDownRight className="size-4" />
          </button>
        )}
      </div>

      <div className={`flex items-center justify-center gap-3 rounded-3xl p-3 text-center sm:gap-8 sm:p-4 ${done ? "bg-[#E5F4E8]" : "bg-[#FFF3D9]"}`}>
        <div className="flex w-[36%] max-w-40 shrink-0 items-center justify-center rounded-full bg-[#FFFDF8] p-2">
          <VocabPicture item={target} size={144} />
        </div>
        <div className="min-w-0 max-w-[55%] [overflow-wrap:anywhere]">
          <h2 className="text-xl font-extrabold sm:text-3xl">
            {reveal ? <span lang="en" className="text-2xl sm:text-4xl">{target.word}</span> : "怎么说？"}
          </h2>
          {target.visual_hint_zh && <p className="mt-1 text-sm font-bold text-[#68594B]">{target.visual_hint_zh}</p>}
        </div>
      </div>
      <p role="status" className="min-h-6 text-center text-sm font-bold text-[#285C45] [overflow-wrap:anywhere]">
        {audioNotice || reading.message || (micAvailable ? "先听一听，再点麦克风读。" : "听听示范，自己跟着读一遍吧。")}
      </p>
      <div className={`flex flex-wrap items-center justify-center gap-2 ${threeActions ? "max-sm:[&>button]:px-2 max-sm:[&>button]:gap-1 max-sm:[&>button>svg]:size-4" : ""}`}>
        <button type="button" disabled={recording} onClick={() => void demonstrate(target)}
          className={action + " bg-[#F8D479] text-[#573B0B]"}>
          <Volume2 className="size-5" /> 听示范
        </button>
        {done ? (
          <button type="button" onClick={advance} className={primary}>
            {index + 1 < cards.length ? "下一张看图说" : "看看这一组"} <ArrowRight className="size-4" />
          </button>
        ) : recording ? (
          <button type="button" onClick={reading.cancelRecording} className={action + " bg-[#99411F] text-white"}>
            <Square className="size-4 fill-current" /> 取消录音
          </button>
        ) : (
          <>
            {micAvailable && (
              <button type="button" onClick={() => { setAudioNotice(""); void reading.record(); }}
                className={action + " bg-[#28659A] text-white"}>
                <Mic className="size-5" /> 开口说
              </button>
            )}
            {reading.allowSelf && (
              <button type="button" onClick={() => { setAudioNotice(""); reading.selfConfirm(); }} className={primary}>
                <Check className={threeActions ? "hidden sm:block size-5" : "size-5"} /> 我读出来啦
              </button>
            )}
          </>
        )}
      </div>
    </section>
  );
}
