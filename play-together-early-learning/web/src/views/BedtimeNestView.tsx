import { ArrowLeft, EyeOff, Moon, Plus } from "lucide-react";
import { type ReactElement, useCallback, useEffect, useRef, useState } from "react";
import { apiClient } from "../services/apiClient";
import {
  type BedtimeAmbienceMode,
  buildBedtimePageSegments,
  computeNextTrackCursor,
  createBedtimeLullabyPlayer,
  formatSleepCountdown,
} from "../services/bedtimeAudio";
import { useCountdown } from "../services/useCountdown";
import { useReadingReward } from "../services/useReadingReward";
import { useBedtimeResume } from "../services/useBedtimeResume";
import { speakSequence, stopSpeaking } from "../speech/speechBridge";
import type {
  BedtimeLanguageMode,
  BedtimeMood,
  BedtimePlaylistResponse,
  ChildProfile,
  ResumeCursor,
} from "../types/api";
import { BedtimeComposerCard } from "../visualizers/BedtimeComposerCard";
import { BedtimePlayerStage } from "../visualizers/BedtimePlayerStage";
import { BedtimePlaylistSection } from "../visualizers/BedtimePlaylistSection";
import { InlineRetryCard } from "../visualizers/InlineRetryCard";

interface Props {
  child: ChildProfile;
  initialCursor?: ResumeCursor;
  onBack: () => void;
}

export function BedtimeNestView({ child, initialCursor, onBack }: Props): ReactElement {
  const [playlist, setPlaylist] = useState<BedtimePlaylistResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [itemIdx, setItemIdx] = useState(0);
  const [pageIdx, setPageIdx] = useState(0);
  const [languageMode, setLanguageMode] = useState<BedtimeLanguageMode>("zh");
  const [ambience, setAmbience] = useState<BedtimeAmbienceMode>("off");
  const [sleepMinutes, setSleepMinutes] = useState<number>(15);
  const [remaining, startTimer] = useCountdown();
  const [playing, setPlaying] = useState(false);
  const [dimScreen, setDimScreen] = useState(false);
  const [showComposer, setShowComposer] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");

  const runTokenRef = useRef(0);
  const playlistSeq = useRef(0);
  const lullabyRef = useRef(createBedtimeLullabyPlayer());
  const latestRef = useRef({ playlist, languageMode, itemIdx, pageIdx });
  latestRef.current = { playlist, languageMode, itemIdx, pageIdx };

  const { starToast, finish } = useReadingReward(child.id, "bedtime");
  const choosePosition = useBedtimeResume({
    childId: child.id, initialCursor, playlist, itemIdx, pageIdx, languageMode, sleepMinutes,
    onRestore: (patch) => {
      setItemIdx(patch.itemIdx);
      setPageIdx(patch.pageIdx);
      if (patch.languageMode) setLanguageMode(patch.languageMode);
      if (patch.sleepMinutes !== undefined) setSleepMinutes(patch.sleepMinutes);
    },
  });

  const stopPlayback = useCallback((fadeAmbience = false) => {
    runTokenRef.current += 1;
    setPlaying(false);
    startTimer(0);
    stopSpeaking();
    if (fadeAmbience) lullabyRef.current.fadeOutAndStop(1.8);
    else lullabyRef.current.stop();
  }, [startTimer]);

  const loadPlaylist = useCallback(async () => {
    const seq = ++playlistSeq.current;
    setLoading(true);
    setLoadError("");
    try {
      const data = await apiClient.getBedtimePlaylist(child.id);
      if (seq !== playlistSeq.current) return;
      setPlaylist(data);
      setSleepMinutes(data.recommended_sleep_minutes);
      if (data.items.length === 0) setShowComposer(true);
    } catch (err: unknown) {
      if (seq !== playlistSeq.current) return;
      setLoadError(err instanceof Error ? err.message : "故事窝加载失败，请重试");
    } finally {
      if (seq === playlistSeq.current) setLoading(false);
    }
  }, [child.id]);

  useEffect(() => {
    void loadPlaylist();
    const player = lullabyRef.current;
    return () => {
      playlistSeq.current += 1;
      runTokenRef.current += 1;
      stopSpeaking();
      player.stop();
    };
  }, [loadPlaylist]);

  const secondsLeft = playing && sleepMinutes > 0 ? remaining : null;
  useEffect(() => {
    if (secondsLeft !== 0) return;
    stopPlayback(true);
    setAmbience("off");
  }, [secondsLeft, stopPlayback]);

  const handleAmbienceChange = (next: BedtimeAmbienceMode) => {
    setAmbience(next);
    if (next === "off") lullabyRef.current.stop();
    else lullabyRef.current.start(next);
  };

  const startContinuousPlay = async (startItem = itemIdx, startPage = pageIdx) => {
    const items = latestRef.current.playlist?.items ?? [];
    if (!items[startItem]) return;
    stopSpeaking();
    const token = ++runTokenRef.current;
    setPlaying(true);
    choosePosition();
    startTimer(sleepMinutes * 60);
    if (ambience !== "off") lullabyRef.current.start(ambience);

    let cursor: { itemIndex: number; pageIndex: number } | null = {
      itemIndex: startItem,
      pageIndex: startPage,
    };
    while (cursor && token === runTokenRef.current) {
      const currentItem = latestRef.current.playlist?.items[cursor.itemIndex];
      const page = currentItem?.book.pages[cursor.pageIndex];
      if (!currentItem || !page) break;
      setItemIdx(cursor.itemIndex);
      setPageIdx(cursor.pageIndex);

      const segments = buildBedtimePageSegments(page, latestRef.current.languageMode);
      if (segments.length > 0) {
        const completed = await speakSequence(segments);
        if (!completed || token !== runTokenRef.current) break;
        if (cursor.pageIndex === currentItem.book.pages.length - 1) finish(currentItem.book);
      }
      cursor = computeNextTrackCursor(
        latestRef.current.playlist?.items ?? [],
        cursor.itemIndex,
        cursor.pageIndex,
      );
    }

    if (token === runTokenRef.current) {
      setPlaying(false);
      startTimer(0);
      lullabyRef.current.fadeOutAndStop(2.0);
    }
  };

  const handleCreateTale = async (seriesId: string, dayMemory: string, mood: BedtimeMood) => {
    if (creating) return;
    setCreating(true);
    setCreateError("");
    try {
      stopPlayback(false);
      const seq = playlistSeq.current;
      const { book } = await apiClient.createBedtimeTale(child.id, {
        series_id: seriesId,
        child_day_memory: dayMemory,
        mood,
        language_mode: languageMode,
      });
      if (seq !== playlistSeq.current) return;
      const refreshed = await apiClient.getBedtimePlaylist(child.id);
      if (seq !== playlistSeq.current) return;
      choosePosition();
      stopPlayback();
      setPlaylist(refreshed);
      setItemIdx(Math.max(0, refreshed.items.findIndex((item) => item.book.id === book.id)));
      setPageIdx(0);
      setShowComposer(false);
    } catch (err: unknown) {
      setCreateError(err instanceof Error ? err.message : "晚安故事生成失败，请重试");
    } finally {
      setCreating(false);
    }
  };

  const activeItem = playlist?.items[itemIdx] ?? null;

  return (
    <div className="min-h-screen bg-[#141724] text-[#F5EAD6]">
      {dimScreen && (
        <button
          type="button"
          onClick={() => setDimScreen(false)}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-5 bg-[#0A0C14]/98 px-6 text-center text-[#D8C7A8]"
        >
          <Moon className="h-14 w-14 text-[#F4C97A]/70" />
          <p className="text-lg font-extrabold text-[#F4C97A]/90">
            {playing && activeItem ? `正在轻声伴读《${activeItem.book.title_zh}》` : "故事窝 · 已暂停伴读"}
          </p>
          {secondsLeft !== null && (
            <p className="text-sm font-bold text-[#9F9BB2]">
              定时熄声倒计时：{formatSleepCountdown(secondsLeft)}
            </p>
          )}
          <span className="mt-4 rounded-full border border-white/15 px-4 py-1.5 text-xs font-bold text-[#9F9BB2]">
            轻触任意处唤醒屏幕
          </span>
        </button>
      )}

      <div className="mx-auto flex max-w-4xl flex-col gap-5 px-4 pb-12 pt-4 sm:px-8">
        <header className="flex flex-wrap items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={() => {
              stopPlayback(false);
              onBack();
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#1E2235] px-3.5 py-2 text-sm font-bold text-[#F5EAD6] hover:bg-[#2A2F48]"
          >
            <ArrowLeft className="h-4 w-4" /> 返回分科工坊
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowComposer((v) => !v)}
              className="inline-flex items-center gap-1 rounded-full border border-[#F4C97A]/40 bg-[#F4C97A]/15 px-3.5 py-1.5 text-xs font-extrabold text-[#F4C97A] hover:bg-[#F4C97A]/25"
            >
              <Plus className="h-3.5 w-3.5" /> {showComposer ? "收起定制" : "定制今晚新番"}
            </button>
            <button
              type="button"
              disabled={!activeItem}
              onClick={() => {
                if (!playing) void startContinuousPlay();
                setDimScreen(true);
              }}
              className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-[#1E2235] px-3.5 py-1.5 text-xs font-bold text-[#D9D2C5] hover:bg-[#2A2F48]"
            >
              <EyeOff className="h-3.5 w-3.5" /> 暗屏听故事
            </button>
          </div>
        </header>
        {starToast && (
          <div className="rounded-2xl border border-[#F4C97A]/40 bg-[#242942] px-4 py-2 text-center text-xs font-extrabold text-[#F4C97A]">
            ✨ {starToast}
          </div>
        )}

        <section className="rounded-3xl border border-[#F4C97A]/20 bg-gradient-to-br from-[#1E2238] via-[#191C2E] to-[#141724] p-5">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#F4C97A]/15 text-[#F4C97A]">
              <Moon className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-extrabold text-[#F9EEDB] sm:text-2xl">
                故事窝 · {child.display_name}的晚安伴睡台
              </h1>
              <p className="mt-0.5 text-xs font-medium text-[#B8B4C9] sm:text-sm">
                {playlist?.night_greeting_zh ?? "调暗灯光，盖好小被子，听一个软绵绵的睡前故事吧。"}
              </p>
            </div>
          </div>
        </section>

        {loadError && (
          <InlineRetryCard
            message={loadError}
            onRetry={() => void loadPlaylist()}
            retryLabel="重试加载故事窝"
          />
        )}

        {loading && !playlist ? (
          <p className="py-12 text-center text-sm font-bold text-[#B8B4C9]">正在点亮星空伴睡台...</p>
        ) : (
          playlist && (
            <>
              {showComposer && (
                <BedtimeComposerCard
                  seriesCatalog={playlist.series_catalog}
                  creating={creating}
                  errorMsg={createError}
                  onCreate={(sId, mem, mood) => void handleCreateTale(sId, mem, mood)}
                />
              )}

              {activeItem && (
                <BedtimePlayerStage
                  item={activeItem}
                  pageIdx={pageIdx}
                  playing={playing}
                  languageMode={languageMode}
                  ambience={ambience}
                  sleepMinutes={sleepMinutes}
                  secondsLeft={secondsLeft}
                  onPrevPage={() => {
                    choosePosition();
                    stopPlayback(false);
                    setPageIdx((p) => Math.max(0, p - 1));
                  }}
                  onNextPage={() => {
                    choosePosition();
                    stopPlayback(false);
                    setPageIdx((p) => Math.min(activeItem.page_count - 1, p + 1));
                  }}
                  onTogglePlay={() => (playing ? stopPlayback(false) : void startContinuousPlay(itemIdx, pageIdx))}
                  onChangeLanguage={(mode) => { choosePosition(); setLanguageMode(mode); }}
                  onChangeSleepMinutes={(mins) => {
                    choosePosition();
                    setSleepMinutes(mins);
                    if (playing && mins !== sleepMinutes) startTimer(mins * 60);
                  }}
                  onChangeAmbience={handleAmbienceChange}
                />
              )}

              <BedtimePlaylistSection
                items={playlist.items}
                activeIdx={itemIdx}
                lullabyHintZh={playlist.ambient_lullaby_hint_zh}
                onSelectItem={(idx) => {
                  choosePosition();
                  stopPlayback(false);
                  setItemIdx(idx);
                  setPageIdx(0);
                }}
              />
            </>
          )
        )}
      </div>
    </div>
  );
}
