import { ArrowLeft, Award, Sparkles } from "lucide-react";
import { type ReactElement, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { apiClient } from "../services/apiClient";
import {
  appendPlacement,
  movePlacement,
  removePlacement,
  scalePlacement,
} from "../services/stickerBoardMath";
import { playSuccessChime, playTapPop } from "../speech/soundEffects";
import type {
  BadgeStatus,
  ChildProfile,
  StarJarSkinId,
  StickerAlbumDTO,
  StickerPlacement,
  StickerSceneId,
} from "../types/api";
import { InlineRetryCard } from "../visualizers/InlineRetryCard";
import { PageLoadingCard } from "../visualizers/PageLoadingCard";
import { StarJarSkinPicker } from "../visualizers/stickers/StarJarSkinPicker";
import { StickerBadgeTray } from "../visualizers/stickers/StickerBadgeTray";
import { StickerSceneBoard } from "../visualizers/stickers/StickerSceneBoard";

interface Props {
  child: ChildProfile;
  onBack: () => void;
  onJarSkinChanged?: (childId: string, skin: StarJarSkinId) => void;
}

export function StickerAlbumView({
  child,
  onBack,
  onJarSkinChanged,
}: Props): ReactElement {
  const [album, setAlbum] = useState<StickerAlbumDTO | null>(null);
  const [scene, setScene] = useState<StickerSceneId>("forest");
  const [activeSkin, setActiveSkin] = useState<StarJarSkinId>("honey");
  const [placements, setPlacements] = useState<StickerPlacement[]>([]);
  const [dirty, setDirty] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadErr, setLoadErr] = useState("");
  const [saveNotice, setSaveNotice] = useState("");
  const [saveError, setSaveError] = useState("");
  const skinCbRef = useRef(onJarSkinChanged);
  skinCbRef.current = onJarSkinChanged;

  const loadSeqRef = useRef(0);
  const loadAlbum = useCallback(async () => {
    const seq = loadSeqRef.current + 1;
    loadSeqRef.current = seq;
    setLoading(true);
    setLoadErr("");
    try {
      const data = await apiClient.getStickerAlbum(child.id);
      if (loadSeqRef.current !== seq) return;
      setAlbum(data);
      setScene(data.active_scene);
      setActiveSkin(data.active_jar_skin);
      setPlacements(data.placements);
      setDirty(false);
      skinCbRef.current?.(child.id, data.active_jar_skin);
    } catch (err: unknown) {
      if (loadSeqRef.current !== seq) return;
      setLoadErr(err instanceof Error ? err.message : "贴纸集邮册加载失败，请稍后重试");
    } finally {
      if (loadSeqRef.current === seq) setLoading(false);
    }
  }, [child.id]);

  useEffect(() => {
    void loadAlbum();
  }, [loadAlbum]);

  const badgeMap = useMemo(() => {
    const map = new Map<string, BadgeStatus>();
    for (const b of album?.badges ?? []) map.set(b.id, b);
    return map;
  }, [album]);

  const persistBoard = useCallback(
    async (
      nextScene: StickerSceneId,
      nextSkin: StarJarSkinId,
      nextPlacements: StickerPlacement[],
      noticeText: string,
    ) => {
      if (saving) return;
      setSaving(true);
      setSaveNotice("");
      setSaveError("");
      try {
        const saved = await apiClient.saveStickerBoard(child.id, {
          active_scene: nextScene,
          active_jar_skin: nextSkin,
          placements: nextPlacements,
        });
        setAlbum(saved);
        setScene(saved.active_scene);
        setActiveSkin(saved.active_jar_skin);
        setPlacements(saved.placements);
        setDirty(false);
        setSaveNotice(noticeText);
        skinCbRef.current?.(child.id, saved.active_jar_skin);
        playSuccessChime();
      } catch (err: unknown) {
        setSaveError(err instanceof Error ? err.message : "保存场景失败，请重试");
      } finally {
        setSaving(false);
      }
    },
    [child.id, saving],
  );

  const handlePlaceBadge = (badge: BadgeStatus) => {
    if (!badge.unlocked) return;
    playTapPop();
    setPlacements((prev) => appendPlacement(prev, badge.id, scene, 50, 52));
    setDirty(true);
    setSaveNotice("");
    setSaveError("");
  };

  const handleSelectSkin = (nextSkin: StarJarSkinId) => {
    if (saving) return;
    playTapPop();
    void persistBoard(scene, nextSkin, placements, "已换上新星罐皮肤并保存！");
  };

  if (loading && !album) {
    return <PageLoadingCard label="正在打开森林贴纸集邮册..." hint="整理已解锁贴纸与星罐皮肤" />;
  }

  if (loadErr && !album) {
    return (
      <div className="mx-auto max-w-4xl p-6">
        <InlineRetryCard message={loadErr} onRetry={() => void loadAlbum()} />
      </div>
    );
  }

  if (!album) return <></>;

  return (
    <div className="mx-auto flex min-h-screen max-w-5xl flex-col gap-5 px-4 pb-12 pt-4 sm:px-8">
      <header className="sticky top-2 z-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#2B241E]/12 bg-[#FAF5EB]/92 px-3.5 py-2.5 shadow-[0_6px_20px_-8px_rgba(74,52,30,0.14)] backdrop-blur-md">
        <button
          type="button"
          onClick={() => {
            playTapPop();
            onBack();
          }}
          className="tactile-btn inline-flex min-h-10 items-center gap-1.5 rounded-xl border-[#2B241E]/22 bg-[#FFFDF8] px-3.5 py-1.5 text-sm font-extrabold text-[#2B241E]"
        >
          <ArrowLeft className="h-4 w-4" /> 返回
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FEF6E0] px-3.5 py-1 text-xs font-extrabold text-[#7D520A]">
            <Award className="h-4 w-4 text-[#D89216]" />
            已收集 {album.unlocked_badge_count}/{album.total_badge_count} 枚贴纸
          </span>
          {album.newly_unlocked_badge_ids.length > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#FFF5EE] px-3 py-1 text-xs font-extrabold text-[#D96B43]">
              <Sparkles className="h-3.5 w-3.5" /> 新解锁 {album.newly_unlocked_badge_ids.length} 枚
            </span>
          )}
        </div>
      </header>

      <section className="paper-card rounded-3xl px-5 py-4 sm:px-7">
        <h1 className="text-xl font-extrabold text-[#2B241E] sm:text-2xl">
          {child.avatar_emoji || "🌟"} {child.display_name}的森林贴纸集邮册
        </h1>
        <p className="mt-1 text-xs font-semibold text-[#68594B] sm:text-sm">
          解锁成就贴纸，拖拽摆放到森林、海底或星空场景板，还能为魔法星星罐换皮肤！
        </p>
      </section>

      <StickerSceneBoard
        scene={scene}
        placements={placements}
        badgeMap={badgeMap}
        dirty={dirty}
        saving={saving}
        saveNotice={saveNotice}
        saveError={saveError}
        onChangeScene={(next) => {
          playTapPop();
          setScene(next);
          setDirty(true);
        }}
        onMove={(id, xPct, yPct) => {
          setPlacements((prev) => movePlacement(prev, id, xPct, yPct));
          setDirty(true);
        }}
        onScale={(id, delta) => {
          setPlacements((prev) => scalePlacement(prev, id, delta));
          setDirty(true);
        }}
        onRemove={(id) => {
          setPlacements((prev) => removePlacement(prev, id));
          setDirty(true);
        }}
        onSave={() => void persistBoard(scene, activeSkin, placements, "场景布置已保存好啦！")}
      />

      <StarJarSkinPicker
        skins={album.jar_skins}
        activeSkin={activeSkin}
        onSelectSkin={handleSelectSkin}
      />

      <StickerBadgeTray
        badges={album.badges}
        newlyUnlockedIds={album.newly_unlocked_badge_ids}
        onPlaceBadge={handlePlaceBadge}
      />
    </div>
  );
}
