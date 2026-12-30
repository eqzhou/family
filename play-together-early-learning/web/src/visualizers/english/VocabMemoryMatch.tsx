import { ImageIcon, RotateCcw, Sparkles, Volume2 } from "lucide-react";
import { type ReactElement, useEffect, useRef, useState } from "react";
import { speakText, stopSpeaking } from "../../speech/speechBridge";
import { playGentleNudge, playSuccessChime, playTapPop } from "../../speech/soundEffects";
import type { VocabWallItem } from "../../types/api";
import { VocabPicture } from "./VocabPicture";
import { memoryWords, shuffle, vocabPictureKey } from "../../services/vocabQuiz";

interface Props {
  pool: VocabWallItem[];
  onCompleteRound: (matchedWords: VocabWallItem[]) => void;
  onResetFilters: () => void;
}

interface MemoryTile {
  key: string;
  wordId: string;
  kind: "picture" | "audio";
  item: VocabWallItem;
}

function buildMemoryDeck(pool: readonly VocabWallItem[], pairCount: number): {
  tiles: MemoryTile[];
  words: VocabWallItem[];
} {
  const uniqueByIcon = memoryWords(pool, pairCount);
  const tiles: MemoryTile[] = uniqueByIcon.flatMap((item) => [
    { key: `pic-${item.id}`, wordId: item.id, kind: "picture" as const, item },
    { key: `aud-${item.id}`, wordId: item.id, kind: "audio" as const, item },
  ]);
  return {
    tiles: shuffle(tiles),
    words: uniqueByIcon,
  };
}

export function VocabMemoryMatch({
  pool,
  onCompleteRound,
  onResetFilters,
}: Props): ReactElement {
  const [pairCount, setPairCount] = useState<4 | 6>(4);
  const [deck, setDeck] = useState(() => buildMemoryDeck(pool, Math.min(4, pool.length)));
  const [flipped, setFlipped] = useState<string[]>([]);
  const [matchedIds, setMatchedIds] = useState<string[]>([]);
  const [locked, setLocked] = useState(false);
  const [notice, setNotice] = useState("翻一张图，再找配对的声音。");
  const resetTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (resetTimerRef.current !== null) window.clearTimeout(resetTimerRef.current);
      stopSpeaking();
    };
  }, []);

  const pictures = new Set(pool.map(vocabPictureKey)).size;
  if (pictures < 4) {
    return (
      <section className="paper-card flex flex-col items-center gap-4 rounded-3xl p-8 text-center">
        <p className="text-base font-extrabold text-[#2B241E]">
          听音翻牌配对需要 4 张不同的图，换一组试试吧！
        </p>
        <button
          type="button"
          onClick={onResetFilters}
          className="rounded-full border-2 border-[#2B241E] bg-[#F6D58E] px-6 py-2.5 text-sm font-extrabold"
        >
          用全部图卡玩
        </button>
      </section>
    );
  }

  const startFresh = (nextPairs: 4 | 6) => {
    playTapPop();
    stopSpeaking();
    if (resetTimerRef.current !== null) window.clearTimeout(resetTimerRef.current);
    setPairCount(nextPairs);
    setDeck(buildMemoryDeck(pool, Math.min(nextPairs, pool.length)));
    setFlipped([]);
    setMatchedIds([]);
    setLocked(false);
    setNotice("翻一张图，再找配对的声音。");
  };

  const handleFlip = (tile: MemoryTile) => {
    if (locked || matchedIds.includes(tile.wordId)) return;
    playTapPop();
    void speakText(tile.item.word, "en-US");
    const first = deck.tiles.find(t => t.key === flipped[0]);
    if (!first || first.kind === tile.kind) {
      setFlipped([tile.key]);
      setNotice(tile.kind === "picture" ? "找一张声音卡，听听看。" : "找一张图片卡，配成一对。");
      return;
    }

    if (first.wordId === tile.wordId) {
      playSuccessChime();
      const nextMatched = [...matchedIds, tile.wordId];
      setMatchedIds(nextMatched);
      setFlipped([]);
      if (nextMatched.length >= deck.words.length) {
        setNotice(`${deck.words.length} 对都找到啦！`);
        onCompleteRound(deck.words);
      } else {
        setNotice(`${tile.item.word} 配对成功！${nextMatched.length}/${deck.words.length}`);
      }
    } else {
      setFlipped([first.key, tile.key]);
      playGentleNudge();
      setLocked(true);
      setNotice("记住位置，再试一次吧。");
      resetTimerRef.current = window.setTimeout(() => {
        resetTimerRef.current = null;
        setFlipped([]);
        setLocked(false);
      }, 950);
    }
  };

  const allDone = matchedIds.length >= deck.words.length && deck.words.length > 0;

  return (
    <section className="paper-card flex flex-col items-center gap-3 rounded-3xl p-3 sm:p-6 [@media(max-height:680px)]:gap-1.5 [@media(max-height:680px)]:p-2">
      <div className="flex flex-wrap items-center justify-center gap-2">
        {([4, 6] as const).map((cnt) => (
          <button
            key={cnt}
            type="button"
            disabled={pictures < cnt}
            aria-pressed={pairCount === cnt}
            onClick={() => { if (cnt !== pairCount) startFresh(cnt); }}
            className={`min-h-11 rounded-full border border-[#DFD4C3] px-3 py-1 text-xs font-extrabold disabled:opacity-40 ${
              pairCount === cnt ? "bg-[#F6D58E] text-[#2B241E]" : "bg-[#FFFDF8] text-[#68594B]"
            }`}
          >
            {cnt} 对翻牌
          </button>
        ))}
        <button
          type="button"
          onClick={() => startFresh(pairCount)}
          className="inline-flex min-h-11 items-center gap-1 rounded-full border border-[#2B241E]/25 bg-[#FAF6EE] px-3.5 py-1 text-xs font-extrabold text-[#2B241E]"
        >
          <RotateCcw className="h-3.5 w-3.5" /> 重新洗牌
        </button>
      </div>

      <p role="status" className="text-center text-sm font-extrabold text-[#225C3E]">
        {notice}
      </p>

      <div className="grid w-full max-w-2xl grid-cols-4 gap-2 [@media(max-height:680px)]:gap-1">
        {deck.tiles.map((tile, index) => {
          const isMatched = matchedIds.includes(tile.wordId);
          const isOpen = isMatched || flipped.includes(tile.key);
          return (
            <button
              key={tile.key}
              type="button"
              disabled={isMatched}
              aria-label={isOpen ? `${isMatched ? "已配对" : "已翻开"} ${tile.item.word}` : `第 ${index + 1} 张${tile.kind === "picture" ? "图片" : "声音"}卡`}
              onClick={() => handleFlip(tile)}
              className={`relative flex min-w-0 min-h-20 sm:min-h-28 [@media(max-height:680px)]:min-h-14 [@media(max-height:680px)]:[&>span]:max-w-11 flex-col items-center justify-center gap-1 rounded-2xl border p-1 text-center [overflow-wrap:anywhere] transition active:scale-95 ${
                isMatched
                  ? "border-[#388660] bg-[#EBF7F0] opacity-85"
                  : isOpen
                    ? "border-[#2B241E] bg-[#FFFDF8]"
                    : tile.kind === "audio" ? "border-[#B1D0C2] bg-[#DEF0E7] hover:bg-[#CBE9D9]" : "border-[#E0C17A] bg-[#FBE6A9] hover:bg-[#F6D58E]"
              }`}
            >
              {!isOpen ? (
                tile.kind === "picture" ? <ImageIcon className="size-6 text-[#805513]" /> : <Volume2 className="size-6 text-[#295E48]" />
              ) : tile.kind === "picture" ? (
                <VocabPicture item={tile.item} size={64} />
              ) : (
                <div className="flex max-w-full flex-col items-center gap-1">
                  <Volume2 className="h-6 w-6 text-[#388660]" />
                  <span className="text-xs sm:text-base font-extrabold text-[#2B241E]">{tile.item.word}</span>
                </div>
              )}
            </button>
          );
        })}
      </div>

      {allDone && (
        <button
          type="button"
          onClick={() => startFresh(pairCount)}
          className="animate-pop inline-flex items-center gap-2 rounded-full border-2 border-[#2B241E] bg-[#388660] px-7 py-2.5 text-sm font-extrabold text-white"
        >
          <Sparkles className="h-4 w-4" /> 再玩一局听音翻牌
        </button>
      )}
    </section>
  );
}
