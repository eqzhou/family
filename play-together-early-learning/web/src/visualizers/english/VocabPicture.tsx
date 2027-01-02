import { vocabPictureKey } from "../../services/vocabQuiz";
import type { VocabWallItem } from "../../types/api";
import { TokenIllustration } from "../SvgIcons";

export function VocabPicture({ item, size }: { item: VocabWallItem; size: number }) {
  const key = vocabPictureKey(item);
  return (
    <span aria-hidden className="relative grid min-w-0 max-w-full grid-cols-1 aspect-square place-items-center [&>img]:max-w-full [&>img]:h-auto! [&>svg]:max-w-full [&>svg]:h-auto!"
      style={{ width: size }}>
      {key !== item.icon_key
        ? <span className="leading-none" style={{ fontSize: `min(${size * 0.78}px, 14vw)` }}>{key}</span>
        : <TokenIllustration iconKey={key} size={size} tintHex={item.color_hex} />}
      {item.badge_emoji && key === item.icon_key && size >= 60 && (
        <span className="absolute bottom-0 right-0 grid size-7 place-items-center rounded-full bg-white text-base shadow-sm">{item.badge_emoji}</span>
      )}
    </span>
  );
}
