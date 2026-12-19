import { ArrowLeft, EyeOff, Moon, Plus, Star, Wind } from "lucide-react";
import { type ReactElement, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { apiClient } from "../services/apiClient";
import {
  type BedtimeAmbienceMode,
  type BedtimeVoiceId,
  formatSleepCountdown,
} from "../services/bedtimeAudio";
import { useBedtimePlayback } from "../services/useBedtimePlayback";
import { useBedtimeResume } from "../services/useBedtimeResume";
import { useChildStars } from "../services/useChildStars";
import { useCountdown } from "../services/useCountdown";
import { useReadingReward } from "../services/useReadingReward";
import type {
  BedtimeLanguageMode,
  BedtimePlaylistResponse,
  ChildProfile,
  ChildStarSummary,
  ParentVoicePlayMode,
  ResumeCursor,
} from "../types/api";
import { BedtimeBreathingModal } from "../visualizers/BedtimeBreathingModal";
import { BedtimeComposerCard, type BedtimeCreateInput } from "../visualizers/BedtimeComposerCard";
import { BedtimeParentVoiceCard } from "../visualizers/BedtimeParentVoiceCard";
import { BedtimePlayerStage } from "../visualizers/BedtimePlayerStage";
import { BedtimePlaylistSection } from "../visualizers/BedtimePlaylistSection";
import { CelebrationBurst } from "../visualizers/CelebrationBurst";
import { InlineRetryCard } from "../visualizers/InlineRetryCard";

interface Props {
  child: ChildProfile;
  initialCursor?: ResumeCursor;
  starSummary?: ChildStarSummary | null;
  onBack: () => void;
}

export function BedtimeNestView({
  child,
  initialCursor,
  starSummary,
  onBack,
}: Props): ReactElement {
  const starState = useChildStars(child.id, starSummary);
  const [playlist, setPlaylist] = useState<BedtimePlaylistResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [itemIdx, setItemIdx] = useState(0);
  const [pageIdx, setPageIdx] = useState(0);
  const [languageMode, setLanguageMode] = useState<BedtimeLanguageMode>("zh");
  const [voice, setVoice] = useState<BedtimeVoiceId>("marin");
  const [speechSpeed, setSpeechSpeed] = useState(0.8);
  const [voiceVolume, setVoiceVolume] = useState(0.95);
  const [ambience, setAmbience] = useState<BedtimeAmbienceMode>("off");
  const [ambientVolume, setAmbientVolume] = useState(0.65);
  const [keepAmbienceAfterEnd, setKeepAmbienceAfterEnd] = useState(false);
  const [repeatSingle, setRepeatSingle] = useState(false);
  const [filterMode, setFilterMode] = useState<"all" | "bedtime_only">("all");
  const [customOrder, setCustomOrder] = useState<string[]>([]);
  const [sleepMinutes, setSleepMinutes] = useState(15);
  const [remaining, startTimer] = useCountdown();
  const [dimScreen, setDimScreen] = useState(false);
  const initialDayMemory =
    typeof initialCursor?.day_memory === "string" ? initialCursor.day_memory.trim() : "";
  const [showBreathing, setShowBreathing] = useState(false);
  const [showComposer, setShowComposer] = useState(Boolean(initialDayMemory));
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");
  const [createToast, setCreateToast] = useState("");
  const playlistSeq = useRef(0);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => () => {
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
  }, []);

  useEffect(() => {
    if (initialDayMemory) setShowComposer(true);
  }, [initialDayMemory]);

  const visibleItems = useMemo(() => {
    const raw = playlist?.items ?? [];
    const filtered = filterMode === "bedtime_only"
      ? raw.filter((it) => it.book.theme.startsWith("bedtime:"))
      : raw;
    if (customOrder.length === 0) return filtered;
    const rank = new Map(customOrder.map((id, i) => [id, i]));
    return [...filtered].sort((a, b) => (rank.get(a.book.id) ?? 999) - (rank.get(b.book.id) ?? 999));
  }, [playlist, filterMode, customOrder]);

  const { starToast, finish } = useReadingReward(child.id, "bedtime", (delta) =>
    starState.applyServerEarned(delta),
  );
  const choosePosition = useBedtimeResume({
    childId: child.id, initialCursor, playlist, itemIdx, pageIdx, languageMode, sleepMinutes,
    onRestore: (patch) => {
      setItemIdx(patch.itemIdx);
      setPageIdx(patch.pageIdx);
      if (patch.languageMode) setLanguageMode(patch.languageMode);
      if (patch.sleepMinutes !== undefined) setSleepMinutes(patch.sleepMinutes);
    },
  });

  const safeItemIdx = Math.min(itemIdx, Math.max(0, visibleItems.length - 1));
  const { playing, stopPlayback, dispose, setAmbiencePlayer, setAmbienceVolume, startContinuousPlay } =
    useBedtimePlayback({
      items: visibleItems,
      languageMode,
      voice,
      speechSpeed,
      voiceVolume,
      ambience,
      ambientVolume,
      keepAmbienceAfterEnd,
      repeatSingle,
      parentVoiceUrl: playlist?.parent_voice_url ?? "",
      playParentVoiceMode: (playlist?.play_parent_voice_mode ?? "both") as ParentVoicePlayMode,
      sleepMinutes,
      itemIdx: safeItemIdx,
      pageIdx,
      setItemIdx,
      setPageIdx,
      startTimer,
      choosePosition,
      finishBook: finish,
    });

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
      if (seq === playlistSeq.current) setLoadError(err instanceof Error ? err.message : "故事窝加载失败，请重试");
    } finally {
      if (seq === playlistSeq.current) setLoading(false);
    }
  }, [child.id]);

  useEffect(() => {
    void loadPlaylist();
    return () => { playlistSeq.current += 1; dispose(); };
  }, [loadPlaylist, dispose]);

  const secondsLeft = playing && sleepMinutes > 0 ? remaining : null;
  useEffect(() => {
    if (secondsLeft !== 0) return;
    stopPlayback(2.0, !keepAmbienceAfterEnd);
    if (!keepAmbienceAfterEnd) setAmbience("off");
  }, [secondsLeft, stopPlayback, keepAmbienceAfterEnd]);

  const handleCreateTale = async (input: BedtimeCreateInput) => {
    if (creating) return;
    setCreating(true);
    setCreateError("");
    try {
      stopPlayback(0, false);
      const { book } = await apiClient.createBedtimeTale(child.id, {
        series_id: input.seriesId,
        child_day_memory: input.dayMemory,
        mood: input.mood,
        language_mode: languageMode,
        soothe_theme: input.sootheTheme || undefined,
        freeform_idea: input.freeformIdea || undefined,
        generate_cover: input.generateCover || undefined,
      });
      setShowComposer(false);
      void starState.refreshStars(2);
      setCreateToast(`晚安故事《${book.title_zh}》已生成！星星罐 +2 ⭐`);
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = window.setTimeout(() => {
        toastTimerRef.current = null;
        setCreateToast("");
      }, 4200);
      try {
        const refreshed = await apiClient.getBedtimePlaylist(child.id);
        choosePosition();
        setPlaylist(refreshed);
        setFilterMode("all");
        setCustomOrder([]);
        setItemIdx(Math.max(0, refreshed.items.findIndex((it) => it.book.id === book.id)));
        setPageIdx(0);
      } catch {
        setCreateError("晚安故事已保存，但列表刷新失败，请稍后手动刷新。");
      }
    } catch (err: unknown) {
      setCreateError(err instanceof Error ? err.message : "晚安故事生成失败，请重试");
    } finally {
      setCreating(false);
    }
  };

  const handleMoveItem = (bookId: string, delta: -1 | 1) => {
    const ids = visibleItems.map((it) => it.book.id);
    const idx = ids.indexOf(bookId);
    const next = idx + delta;
    if (idx < 0 || next < 0 || next >= ids.length) return;
    [ids[idx], ids[next]] = [ids[next], ids[idx]];
    setCustomOrder(ids);
  };

  const handleDeleteItem = async (bookId: string) => {
    try {
      stopPlayback(0, false);
      await apiClient.deleteBedtimeTale(child.id, bookId);
      setPlaylist((prev) => prev ? { ...prev, items: prev.items.filter((it) => it.book.id !== bookId) } : prev);
      setCustomOrder((prev) => prev.filter((id) => id !== bookId));
      setPageIdx(0);
    } catch (err: unknown) {
      setCreateError(err instanceof Error ? err.message : "删除晚安故事失败");
    }
  };

  const activeItem = visibleItems[safeItemIdx] ?? null;
  const activeToast = createToast || starToast;

  return (
    <div className="min-h-screen bg-[#141724] text-[#F5EAD6]">
      <CelebrationBurst burstKey={starState.burstKey} />
      {showBreathing && <BedtimeBreathingModal onClose={() => setShowBreathing(false)} />}
      {dimScreen && (
        <button type="button" onClick={() => setDimScreen(false)} className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-5 bg-[#0A0C14]/98 px-6 text-center text-[#D8C7A8]">
          <Moon className="h-14 w-14 text-[#F4C97A]/70" />
          <p className="text-lg font-extrabold text-[#F4C97A]/90">
            {playing && activeItem ? `正在轻声伴读《${activeItem.book.title_zh}》` : "故事窝 · 已暂停伴读"}
          </p>
          {secondsLeft !== null && <p className="text-sm font-bold text-[#9F9BB2]">定时熄声倒计时：{formatSleepCountdown(secondsLeft)}</p>}
          <span className="mt-4 rounded-full border border-white/15 px-4 py-1.5 text-xs font-bold text-[#9F9BB2]">轻触任意处唤醒屏幕</span>
        </button>
      )}
      <div className="mx-auto flex max-w-4xl flex-col gap-5 px-4 pb-12 pt-4 sm:px-8">
        <header className="flex flex-wrap items-center justify-between gap-2.5">
          <button type="button" onClick={() => { stopPlayback(0, true); onBack(); }} className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#1E2235] px-3.5 py-2 text-sm font-bold text-[#F5EAD6]">
            <ArrowLeft className="h-4 w-4" /> 返回分科工坊
          </button>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full border border-[#F4C97A]/40 bg-[#242942] px-3 py-1.5 text-xs font-extrabold text-[#F4C97A]">
              <Star className="h-3.5 w-3.5 fill-[#F4C97A]" /> 星罐 {starState.availableStars}
            </span>
            <button type="button" onClick={() => setShowBreathing(true)} className="inline-flex items-center gap-1 rounded-full border border-[#88B6E6]/40 bg-[#88B6E6]/15 px-3 py-1.5 text-xs font-extrabold text-[#B8D4F5]">
              <Wind className="h-3.5 w-3.5" /> 月亮呼吸仪式
            </button>
            <button type="button" onClick={() => setShowComposer((v) => !v)} className="inline-flex items-center gap-1 rounded-full border border-[#F4C97A]/40 bg-[#F4C97A]/15 px-3 py-1.5 text-xs font-extrabold text-[#F4C97A]">
              <Plus className="h-3.5 w-3.5" /> {showComposer ? "收起定制" : "定制今晚新番"}
            </button>
            <button type="button" disabled={!activeItem} onClick={() => { if (!playing) void startContinuousPlay(); setDimScreen(true); }} className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-[#1E2235] px-3 py-1.5 text-xs font-bold text-[#D9D2C5]">
              <EyeOff className="h-3.5 w-3.5" /> 暗屏听故事
            </button>
          </div>
        </header>
        {activeToast && <div role="status" className="rounded-2xl border border-[#F4C97A]/40 bg-[#242942] px-4 py-2 text-center text-xs font-extrabold text-[#F4C97A]">✨ {activeToast}</div>}
        <section className="rounded-3xl border border-[#F4C97A]/20 bg-gradient-to-br from-[#1E2238] via-[#191C2E] to-[#141724] p-5">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#F4C97A]/15 text-[#F4C97A]"><Moon className="h-6 w-6" /></div>
            <div>
              <h1 className="text-xl font-extrabold text-[#F9EEDB] sm:text-2xl">故事窝 · {child.display_name}的晚安伴睡台</h1>
              <p className="mt-0.5 text-xs font-medium text-[#B8B4C9] sm:text-sm">{playlist?.night_greeting_zh ?? "调暗灯光，盖好小被子，听一个软绵绵的睡前故事吧。"}</p>
            </div>
          </div>
        </section>
        {loadError && <InlineRetryCard message={loadError} onRetry={() => void loadPlaylist()} retryLabel="重试加载故事窝" />}
        {loading && !playlist ? (
          <p className="py-12 text-center text-sm font-bold text-[#B8B4C9]">正在点亮星空伴睡台...</p>
        ) : playlist && (
          <>
            <BedtimeParentVoiceCard
              childId={child.id} childName={child.display_name}
              parentVoiceUrl={playlist.parent_voice_url ?? ""}
              playMode={(playlist.play_parent_voice_mode ?? "both") as ParentVoicePlayMode}
              onUpdated={(mediaId, url, mode) => setPlaylist((prev) => prev ? { ...prev, parent_voice_media_id: mediaId, parent_voice_url: url, play_parent_voice_mode: mode } : prev)}
            />
            {showComposer && (
              <BedtimeComposerCard
                seriesCatalog={playlist.series_catalog}
                sootheThemes={playlist.soothe_themes ?? []}
                initialDayMemory={initialDayMemory}
                creating={creating} errorMsg={createError}
                onCreate={(input) => void handleCreateTale(input)}
              />
            )}
            {activeItem && (
              <BedtimePlayerStage
                item={activeItem} pageIdx={Math.min(pageIdx, Math.max(0, activeItem.page_count - 1))}
                playing={playing} languageMode={languageMode} voice={voice} speechSpeed={speechSpeed}
                voiceVolume={voiceVolume} ambience={ambience} ambientVolume={ambientVolume}
                keepAmbienceAfterEnd={keepAmbienceAfterEnd} repeatSingle={repeatSingle}
                sleepMinutes={sleepMinutes} secondsLeft={secondsLeft}
                onPrevPage={() => { choosePosition(); stopPlayback(0, false); setPageIdx((p) => Math.max(0, p - 1)); }}
                onNextPage={() => { choosePosition(); stopPlayback(0, false); setPageIdx((p) => Math.min(activeItem.page_count - 1, p + 1)); }}
                onTogglePlay={() => (playing ? stopPlayback(0, false) : void startContinuousPlay(safeItemIdx, pageIdx))}
                onToggleRepeat={() => setRepeatSingle((v) => !v)}
                onChangeLanguage={(mode) => { choosePosition(); setLanguageMode(mode); }}
                onChangeVoice={setVoice} onChangeSpeed={setSpeechSpeed} onChangeVoiceVolume={setVoiceVolume}
                onChangeAmbience={(next) => { setAmbience(next); setAmbiencePlayer(next); }}
                onChangeAmbientVolume={(v) => { setAmbientVolume(v); setAmbienceVolume(v); }}
                onToggleKeepAmbience={() => setKeepAmbienceAfterEnd((v) => !v)}
                onChangeSleepMinutes={(mins) => { choosePosition(); setSleepMinutes(mins); if (playing && mins !== sleepMinutes) startTimer(mins * 60); }}
              />
            )}
            <BedtimePlaylistSection
              items={visibleItems} activeBookId={activeItem?.book.id ?? null}
              filterMode={filterMode} repeatSingle={repeatSingle} lullabyHintZh={playlist.ambient_lullaby_hint_zh}
              onChangeFilter={(m) => { setFilterMode(m); setItemIdx(0); setPageIdx(0); }}
              onToggleRepeat={() => setRepeatSingle((v) => !v)}
              onSelectItem={(bookId) => {
                choosePosition(); stopPlayback(0, false);
                setItemIdx(Math.max(0, visibleItems.findIndex((it) => it.book.id === bookId)));
                setPageIdx(0);
              }}
              onMoveItem={handleMoveItem}
              onDeleteItem={(bookId) => void handleDeleteItem(bookId)}
            />
          </>
        )}
      </div>
    </div>
  );
}
