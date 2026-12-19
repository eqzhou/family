import { CheckCircle2, Lock } from "lucide-react";
import type { ReactElement } from "react";
import type { JarSkinStatus, StarJarSkinId } from "../../types/w4a";
import { StarJarGraphic } from "../StarJarGraphic";

interface Props {
  skins: JarSkinStatus[];
  activeSkin: StarJarSkinId;
  onSelectSkin: (skin: StarJarSkinId) => void;
}

export function StarJarSkinPicker({
  skins,
  activeSkin,
  onSelectSkin,
}: Props): ReactElement {
  return (
    <section className="paper-card flex flex-col gap-3 rounded-3xl p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-extrabold text-[#2B241E]">魔法星罐皮肤（4 套）</h2>
        <span className="text-xs font-semibold text-[#68594B]">
          切换并保存后，星星罐弹窗会立刻换上新皮肤
        </span>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {skins.map((skin) => {
          const isCurrent = skin.id === activeSkin;
          return (
            <button
              key={skin.id}
              type="button"
              disabled={!skin.unlocked}
              onClick={() => onSelectSkin(skin.id)}
              className={`relative flex flex-col items-center gap-2 rounded-2xl border-2 p-3 text-center transition ${
                isCurrent
                  ? "border-[#388660] bg-[#EDF9F2]"
                  : skin.unlocked
                    ? "border-[#2B241E]/15 bg-[#FFFDF8] hover:border-[#D89216]"
                    : "cursor-not-allowed border-dashed border-[#2B241E]/18 bg-[#FAF6EE]/80 opacity-80"
              }`}
            >
              {isCurrent && (
                <CheckCircle2 className="absolute right-2 top-2 h-4 w-4 text-[#388660]" />
              )}
              {!skin.unlocked && (
                <Lock className="absolute right-2 top-2 h-4 w-4 text-[#68594B]" />
              )}
              <div className={skin.unlocked ? "" : "opacity-50 grayscale"}>
                <StarJarGraphic fillPct={72} skin={skin.id} size={58} />
              </div>
              <span className="text-xs font-extrabold text-[#2B241E]">{skin.title_zh}</span>
              <span className="text-[10px] font-semibold text-[#68594B]">
                {skin.unlocked ? (isCurrent ? "正在使用" : "点击换装") : skin.unlock_hint_zh}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
