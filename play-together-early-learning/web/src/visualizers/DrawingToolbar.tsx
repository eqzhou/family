import {
  Brush,
  Eraser,
  PaintBucket,
  Redo2,
  RotateCcw,
  Sparkles,
  Trash2,
} from "lucide-react";
import { type ReactElement, useState } from "react";
import {
  DRAWING_PALETTE,
  DRAWING_STAMPS,
  type DrawingBrushTexture,
  type DrawingTool,
} from "../data/drawingCatalog";

interface Props {
  color: string;
  tool: DrawingTool;
  texture: DrawingBrushTexture;
  brushSize: number;
  selectedStamp: string;
  canUndo: boolean;
  canRedo: boolean;
  onSelectColor: (hex: string) => void;
  onSelectTool: (tool: DrawingTool) => void;
  onSelectTexture: (texture: DrawingBrushTexture) => void;
  onSelectSize: (size: number) => void;
  onSelectStamp: (stamp: string) => void;
  onUndo: () => void;
  onRedo: () => void;
  onClearConfirm: () => void;
}

const TEXTURES: ReadonlyArray<{ id: DrawingBrushTexture; label: string }> = [
  { id: "round", label: "圆笔" },
  { id: "crayon", label: "蜡笔" },
  { id: "watercolor", label: "水彩" },
  { id: "rainbow", label: "彩虹" },
];

export function DrawingToolbar({
  color,
  tool,
  texture,
  brushSize,
  selectedStamp,
  canUndo,
  canRedo,
  onSelectColor,
  onSelectTool,
  onSelectTexture,
  onSelectSize,
  onSelectStamp,
  onUndo,
  onRedo,
  onClearConfirm,
}: Props): ReactElement {
  const [confirmClear, setConfirmClear] = useState(false);

  return (
    <div className="flex flex-col gap-2.5 rounded-2xl bg-[#FAF6EE] p-3">
      <div className="flex flex-wrap items-center gap-1.5">
        {DRAWING_PALETTE.map((sw) => (
          <button
            key={sw.hex}
            type="button"
            title={sw.name}
            aria-label={sw.name}
            onClick={() => {
              onSelectColor(sw.hex);
              if (tool === "eraser" || tool === "stamp") onSelectTool("brush");
            }}
            className={`h-8 w-8 rounded-full border-2 transition ${
              tool !== "eraser" && tool !== "stamp" && color === sw.hex
                ? "scale-110 border-[#2B241E] ring-2 ring-[#D96B43]"
                : "border-[#2B241E]/35"
            }`}
            style={{ backgroundColor: sw.hex }}
          />
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ["brush", "画笔", Brush],
              ["bucket", "填色桶", PaintBucket],
              ["eraser", "橡皮", Eraser],
              ["stamp", "印章", Sparkles],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              aria-pressed={tool === id}
              onClick={() => onSelectTool(id)}
              className={`inline-flex items-center gap-1 rounded-xl border-2 border-[#2B241E] px-2.5 py-1 text-xs font-extrabold transition ${
                tool === id ? "bg-[#F6D58E] text-[#2B241E]" : "bg-[#FFFDF8] text-[#43372C]"
              }`}
            >
              <Icon className="h-3.5 w-3.5" /> {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={!canUndo}
            onClick={onUndo}
            className="inline-flex items-center gap-1 rounded-xl border border-[#2B241E]/35 bg-[#FFFDF8] px-2.5 py-1 text-xs font-bold disabled:opacity-35"
          >
            <RotateCcw className="h-3.5 w-3.5" /> 撤销
          </button>
          <button
            type="button"
            disabled={!canRedo}
            onClick={onRedo}
            className="inline-flex items-center gap-1 rounded-xl border border-[#2B241E]/35 bg-[#FFFDF8] px-2.5 py-1 text-xs font-bold disabled:opacity-35"
          >
            <Redo2 className="h-3.5 w-3.5" /> 重做
          </button>
          {confirmClear ? (
            <div className="inline-flex items-center gap-1 rounded-xl border border-[#D96B43] bg-[#FFF5EE] px-2 py-0.5 text-xs font-bold">
              <span className="text-[#9C441F]">确定清空？</span>
              <button
                type="button"
                onClick={() => {
                  setConfirmClear(false);
                  onClearConfirm();
                }}
                className="rounded-lg bg-[#D96B43] px-2 py-0.5 text-white"
              >
                清空
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="rounded-lg bg-white px-2 py-0.5 text-[#68594B]"
              >
                取消
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="inline-flex items-center gap-1 rounded-xl border border-[#2B241E]/35 bg-[#FFFDF8] px-2.5 py-1 text-xs font-bold text-[#D96B43]"
            >
              <Trash2 className="h-3.5 w-3.5" /> 清空
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
        {(tool === "brush" || tool === "eraser") && (
          <>
            <span className="text-[#68594B]">笔粗：</span>
            {([8, 16, 28] as const).map((sz, i) => (
              <button
                key={sz}
                type="button"
                aria-pressed={brushSize === sz}
                onClick={() => onSelectSize(sz)}
                className={`rounded-lg border border-[#2B241E]/30 px-2 py-0.5 ${
                  brushSize === sz ? "bg-[#2B241E] text-white" : "bg-[#FFFDF8]"
                }`}
              >
                {["细笔", "中笔", "粗刷"][i]}
              </button>
            ))}
          </>
        )}

        {tool === "brush" && (
          <>
            <span className="ml-1 text-[#68594B]">质感：</span>
            {TEXTURES.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={texture === item.id}
                onClick={() => onSelectTexture(item.id)}
                className={`rounded-lg border border-[#2B241E]/30 px-2 py-0.5 ${
                  texture === item.id
                    ? "bg-[#D96B43] text-white"
                    : "bg-[#FFFDF8] text-[#2B241E]"
                }`}
              >
                {item.label}
              </button>
            ))}
          </>
        )}

        {tool === "stamp" && (
          <>
            <span className="text-[#68594B]">轻点画布盖章：</span>
            {DRAWING_STAMPS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                aria-pressed={selectedStamp === emoji}
                onClick={() => onSelectStamp(emoji)}
                className={`flex h-8 w-8 items-center justify-center rounded-xl border text-base transition ${
                  selectedStamp === emoji
                    ? "scale-110 border-[#2B241E] bg-[#F6D58E]"
                    : "border-[#2B241E]/20 bg-white"
                }`}
              >
                {emoji}
              </button>
            ))}
          </>
        )}
      </div>
    </div>
  );
}
