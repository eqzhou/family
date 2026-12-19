import { Minus, Plus, Save, Trash2 } from "lucide-react";
import { type PointerEvent as ReactPointerEvent, type ReactElement, useRef, useState } from "react";
import { pointerToBoardPct } from "../../services/stickerBoardMath";
import type { BadgeStatus, StickerPlacement, StickerSceneId } from "../../types/w4a";
import { TokenIllustration } from "../SvgIcons";

interface Props {
  scene: StickerSceneId;
  placements: StickerPlacement[];
  badgeMap: Map<string, BadgeStatus>;
  dirty: boolean;
  saving: boolean;
  saveNotice: string;
  saveError: string;
  onChangeScene: (scene: StickerSceneId) => void;
  onMove: (placementId: string, xPct: number, yPct: number) => void;
  onScale: (placementId: string, delta: number) => void;
  onRemove: (placementId: string) => void;
  onSave: () => void;
}

const SCENES: Array<{ id: StickerSceneId; label: string; bg: string; deco: string }> = [
  {
    id: "forest",
    label: "🌲 森林草地",
    bg: "bg-gradient-to-b from-[#D7F0FA] via-[#EBF7E6] to-[#B7DF9B]",
    deco: "太阳公公与软软草坪，把小贴纸摆进森林里吧",
  },
  {
    id: "ocean",
    label: "🐳 海底乐园",
    bg: "bg-gradient-to-b from-[#AEE4F8] via-[#67BBE0] to-[#2B7CA6]",
    deco: "泡泡摇呀摇，带小动物贴纸一起潜入海底",
  },
  {
    id: "sky",
    label: "🌙 星空云端",
    bg: "bg-gradient-to-b from-[#252154] via-[#40377C] to-[#7465B2]",
    deco: "闪闪星星陪你飞翔，布置专属魔法夜空",
  },
];

export function StickerSceneBoard({
  scene,
  placements,
  badgeMap,
  dirty,
  saving,
  saveNotice,
  saveError,
  onChangeScene,
  onMove,
  onScale,
  onRemove,
  onSave,
}: Props): ReactElement {
  const boardRef = useRef<HTMLDivElement | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const sceneMeta = SCENES.find((s) => s.id === scene) ?? SCENES[0];
  const visible = placements.filter((p) => p.scene === scene);

  const handlePointerDown = (e: ReactPointerEvent<HTMLButtonElement>, placementId: string) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDraggingId(placementId);
    setSelectedId(placementId);
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLButtonElement>, placementId: string) => {
    if (draggingId !== placementId || !boardRef.current) return;
    const rect = boardRef.current.getBoundingClientRect();
    const { xPct, yPct } = pointerToBoardPct(e.clientX, e.clientY, rect);
    onMove(placementId, xPct, yPct);
  };

  const handlePointerUp = (e: ReactPointerEvent<HTMLButtonElement>, placementId: string) => {
    if (draggingId !== placementId) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture already released.
    }
    setDraggingId(null);
  };

  const selected = visible.find((p) => p.id === selectedId) ?? null;

  return (
    <section className="paper-card flex flex-col gap-3 rounded-3xl p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {SCENES.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onChangeScene(item.id)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-extrabold transition ${
                scene === item.id
                  ? "border-2 border-[#2B241E] bg-[#F6D58E] text-[#2B241E]"
                  : "border border-[#2B241E]/18 bg-[#FAF6EE] text-[#68594B] hover:bg-[#F3EAD8]"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          disabled={saving || (!dirty && !saveError)}
          onClick={onSave}
          className="tactile-btn inline-flex items-center gap-1.5 rounded-full border-[#225C3E] bg-[#388660] px-4 py-1.5 text-xs font-extrabold text-white disabled:opacity-50"
        >
          <Save className="h-3.5 w-3.5" />
          {saving ? "保存中..." : dirty ? "保存我的场景" : "已保存"}
        </button>
      </div>

      {saveNotice && (
        <p className="rounded-xl bg-[#EDF9F2] px-3 py-1.5 text-xs font-extrabold text-[#225C3E]">
          {saveNotice}
        </p>
      )}
      {saveError && (
        <p role="alert" className="rounded-xl bg-[#FFF5EE] px-3 py-1.5 text-xs font-extrabold text-[#D96B43]">
          {saveError}
        </p>
      )}

      <div
        ref={boardRef}
        onClick={() => setSelectedId(null)}
        className={`relative h-[320px] w-full overflow-hidden rounded-3xl border-2 border-[#2B241E]/25 sm:h-[380px] ${sceneMeta.bg}`}
      >
        {/* Soft decorative scenery SVG */}
        <svg
          className="pointer-events-none absolute inset-0 h-full w-full opacity-55"
          viewBox="0 0 800 380"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          {scene === "forest" && (
            <>
              <circle cx="690" cy="68" r="42" fill="#FDE68A" />
              <ellipse cx="160" cy="360" rx="220" ry="70" fill="#86C67C" />
              <ellipse cx="620" cy="368" rx="260" ry="82" fill="#6BB56B" />
            </>
          )}
          {scene === "ocean" && (
            <>
              <circle cx="150" cy="95" r="14" fill="#E0F7FF" opacity="0.65" />
              <circle cx="182" cy="145" r="8" fill="#E0F7FF" opacity="0.55" />
              <circle cx="660" cy="110" r="18" fill="#E0F7FF" opacity="0.5" />
              <ellipse cx="400" cy="378" rx="440" ry="44" fill="#E8C98A" opacity="0.7" />
            </>
          )}
          {scene === "sky" && (
            <>
              <circle cx="120" cy="60" r="4" fill="#FEF08A" />
              <circle cx="290" cy="48" r="3" fill="#FFFFFF" />
              <circle cx="480" cy="72" r="3.5" fill="#FDE68A" />
              <path d="M680 42a32 32 0 1 0 0 60 25 25 0 0 1 0-60z" fill="#FEF08A" opacity="0.9" />
              <ellipse cx="220" cy="356" rx="210" ry="48" fill="#FFFDF8" opacity="0.25" />
              <ellipse cx="620" cy="362" rx="220" ry="46" fill="#FFFDF8" opacity="0.22" />
            </>
          )}
        </svg>

        {visible.length === 0 && (
          <p
            className={`pointer-events-none absolute inset-x-6 top-1/2 -translate-y-1/2 text-center text-sm font-extrabold ${
              scene === "sky" || scene === "ocean" ? "text-white/90" : "text-[#4C4035]/80"
            }`}
          >
            {sceneMeta.deco} · 点下方已解锁贴纸放进来，手指拖拽可自由移动
          </p>
        )}

        {visible.map((pl) => {
          const badge = badgeMap.get(pl.badge_id);
          if (!badge) return null;
          const isSelected = pl.id === selectedId;
          return (
            <button
              key={pl.id}
              type="button"
              aria-label={`拖动贴纸 ${badge.title_zh}`}
              onClick={(e) => {
                e.stopPropagation();
                setSelectedId(pl.id);
              }}
              onPointerDown={(e) => handlePointerDown(e, pl.id)}
              onPointerMove={(e) => handlePointerMove(e, pl.id)}
              onPointerUp={(e) => handlePointerUp(e, pl.id)}
              onPointerCancel={(e) => handlePointerUp(e, pl.id)}
              style={{
                left: `${pl.x_pct}%`,
                top: `${pl.y_pct}%`,
                transform: `translate(-50%, -50%) scale(${pl.scale}) rotate(${pl.rotation}deg)`,
                touchAction: "none",
              }}
              className={`absolute flex cursor-grab select-none flex-col items-center rounded-2xl p-1 active:cursor-grabbing ${
                isSelected ? "bg-white/45 ring-2 ring-[#F6D58E]" : ""
              }`}
            >
              <TokenIllustration iconKey={badge.icon_key} size={58} />
            </button>
          );
        })}
      </div>

      {selected && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#FAF6EE] px-3.5 py-2 text-xs font-extrabold">
          <span className="text-[#2B241E]">
            已选中：{badgeMap.get(selected.badge_id)?.title_zh ?? "贴纸"}（{Math.round(selected.scale * 100)}%）
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              aria-label="缩小贴纸"
              onClick={() => onScale(selected.id, -0.15)}
              className="flex h-8 w-8 items-center justify-center rounded-full border border-[#2B241E]/20 bg-white text-[#2B241E]"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              aria-label="放大贴纸"
              onClick={() => onScale(selected.id, 0.15)}
              className="flex h-8 w-8 items-center justify-center rounded-full border border-[#2B241E]/20 bg-white text-[#2B241E]"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              aria-label="移除贴纸"
              onClick={() => {
                onRemove(selected.id);
                setSelectedId(null);
              }}
              className="inline-flex h-8 items-center gap-1 rounded-full border border-[#D96B43]/40 bg-[#FFF5EE] px-2.5 text-[#D96B43]"
            >
              <Trash2 className="h-3.5 w-3.5" /> 拿下来
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
