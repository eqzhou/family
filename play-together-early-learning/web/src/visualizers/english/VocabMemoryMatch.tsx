import { RotateCcw, Sparkles, Volume2 } from "lucide-react";
import { type ReactElement, useEffect, useRef, useState } from "react";
import { speakText, stopSpeaking } from "../../speech/speechBridge";
import { playGentleNudge, playSuccessChime, playTapPop } from "../../speech/soundEffects";
import type { VocabWallItem } from "../../types/api";
import { TokenIllustration } from "../SvgIcons";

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
  const uniqueByIcon: VocabWallItem[] = [];
  const usedIcons = new Set<string>();
  const shuffled = [...pool].sort(() => Math.random() - 0.5);
  for (const w of shuffled) {
    if (!usedIcons.has(w.icon_key)) {
      usedIcons.add(w.icon_key);
      uniqueByIcon.push(w);
      if (uniqueByIcon.length >= pairCount) break;
    }
  }
  if (uniqueByIcon.length < Math.min(pairCount, pool.length)) {
    for (const w of shuffled) {
      if (!uniqueByIcon.some((x) => x.id === w.id)) {
        uniqueByIcon.push(w);
        if (uniqueByIcon.length >= pairCount) break;
      }
    }
  }
  const tiles: MemoryTile[] = uniqueByIcon.flatMap((item) => [
    { key: `pic-${item.id}`, wordId: item.id, kind: "picture" as const, item },
    { key: `aud-${item.id}`, wordId: item.id, kind: "audio" as const, item },
  ]);
  return {
    tiles: tiles.sort(() => Math.random() - 0.5),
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
  const [notice, setNotice] = useState("翻开一张图片卡和一张喇叭单词卡配成一对吧！");
  const resetTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (resetTimerRef.current !== null) window.clearTimeout(resetTimerRef.current);
      stopSpeaking();
    };
  }, []);

  if (pool.length < 4) {
    return (
      <section className="paper-card flex flex-col items-center gap-4 rounded-3xl p-8 text-center">
        <p className="text-base font-extrabold text-[#2B241E]">
          听音翻牌配对至少需要 4 张词卡，先切换回全部词库吧！
        </p>
        <button
          type="button"
          onClick={onResetFilters}
          className="rounded-full border-2 border-[#2B241E] bg-[#F6D58E] px-6 py-2.5 text-sm font-extrabold"
        >
          查看全部词卡 →
        </button>
      </section>
    );
  }

  const startFresh = (nextPairs: 4 | 6) => {
    playTapPop();
    if (resetTimerRef.current !== null) window.clearTimeout(resetTimerRef.current);
    setPairCount(nextPairs);
    setDeck(buildMemoryDeck(pool, Math.min(nextPairs, pool.length)));
    setFlipped([]);
    setMatchedIds([]);
    setLocked(false);
    setNotice("翻开一张图片卡和一张喇叭单词卡配成一对吧！");
  };

  const handleFlip = (tile: MemoryTile) => {
    if (locked || matchedIds.includes(tile.wordId) || flipped.includes(tile.key)) return;
    playTapPop();
    void speakText(tile.item.word, "en-US");
    const nextFlipped = [...flipped, tile.key];
    setFlipped(nextFlipped);

    if (nextFlipped.length < 2) return;
    const first = deck.tiles.find((t) => t.key === nextFlipped[0]);
    if (!first) return;

    if (first.wordId === tile.wordId && first.key !== tile.key) {
      playSuccessChime();
      const nextMatched = [...matchedIds, tile.wordId];
      setMatchedIds(nextMatched);
      setFlipped([]);
      if (nextMatched.length >= deck.words.length) {
        setNotice(`全部 ${deck.words.length} 对配对成功！耳朵记忆力满分！`);
        onCompleteRound(deck.words);
      } else {
        setNotice(`配对成功！“${tile.item.word}” (${nextMatched.length}/${deck.words.length})`);
      }
    } else {
      playGentleNudge();
      setLocked(true);
      setNotice("差一点点～再记记位置重新翻开吧！");
      resetTimerRef.current = window.setTimeout(() => {
        resetTimerRef.current = null;
        setFlipped([]);
        setLocked(false);
      }, 950);
    }
  };

  const allDone = matchedIds.length >= deck.words.length && deck.words.length > 0;

  return (
    <section className="paper-card flex flex-col items-center gap-4 rounded-3xl p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-center gap-2">
        {([4, 6] as const).map((cnt) => (
          <button
            key={cnt}
            type="button"
            disabled={pool.length < cnt}
            onClick={() => startFresh(cnt)}
            className={`rounded-full border-2 border-[#2B241E] px-4 py-1 text-xs font-extrabold disabled:opacity-40 ${
              pairCount === cnt ? "bg-[#F6D58E] text-[#2B241E]" : "bg-[#FFFDF8] text-[#68594B]"
            }`}
          >
            {cnt} 对翻牌
          </button>
        ))}
        <button
          type="button"
          onClick={() => startFresh(pairCount)}
          className="inline-flex items-center gap-1 rounded-full border border-[#2B241E]/25 bg-[#FAF6EE] px-3.5 py-1 text-xs font-extrabold text-[#2B241E]"
        >
          <RotateCcw className="h-3.5 w-3.5" /> 重新洗牌
        </button>
      </div>

      <p role="status" className="text-center text-sm font-extrabold text-[#225C3E]">
        {notice}
      </p>

      <div
        className={`grid w-full max-w-2xl gap-3 ${
          deck.words.length >= 6 ? "grid-cols-3 sm:grid-cols-4" : "grid-cols-2 sm:grid-cols-4"
        }`}
      >
        {deck.tiles.map((tile) => {
          const isMatched = matchedIds.includes(tile.wordId);
          const isOpen = isMatched || flipped.includes(tile.key);
          return (
            <button
              key={tile.key}
              type="button"
              disabled={isMatched}
              onClick={() => handleFlip(tile)}
              className={`relative flex h-28 flex-col items-center justify-center gap-1 rounded-2xl border-2 p-2 text-center transition active:scale-95 ${
                isMatched
                  ? "border-[#388660] bg-[#EBF7F0] opacity-85"
                  : isOpen
                    ? "border-[#2B241E] bg-[#FFFDF8]"
                    : "border-[#2B241E] bg-[#F6D58E]/75 hover:bg-[#F6D58E]"
              }`}
            >
              {!isOpen ? (
                <span className="text-2xl font-extrabold text-[#7D520A]">?</span>
              ) : tile.kind === "picture" ? (
                <>
                  <TokenIllustration
                    iconKey={tile.item.icon_key}
                    size={64}
                    tintHex={tile.item.color_hex}
                  />
                  {tile.item.badge_emoji && (
                    <span className="absolute right-1.5 top-1.5 text-sm" aria-hidden="true">
                      {tile.item.badge_emoji}
                    </span>
                  )}
                </>
              ) : (
                <div className="flex flex-col items-center gap-1">
                  <Volume2 className="h-6 w-6 text-[#388660]" />
                  <span className="text-base font-extrabold text-[#2B241E]">{tile.item.word}</span>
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
