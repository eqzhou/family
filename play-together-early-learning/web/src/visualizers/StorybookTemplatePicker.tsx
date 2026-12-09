import { ChevronDown, ChevronUp, Dice5, X } from "lucide-react";
import type { ReactElement } from "react";
import {
  STORYBOOK_PROTAGONISTS,
  STORYBOOK_SETTINGS,
  STORYBOOK_THEMES,
} from "../data/storybookTemplates";
import { TokenIllustration } from "./SvgIcons";

interface Props {
  open: boolean;
  protagonist: string;
  setting: string;
  theme: string;
  selectedTags: string[];
  onToggleOpen: () => void;
  onToggleProtagonist: (id: string) => void;
  onToggleSetting: (id: string) => void;
  onToggleTheme: (t: string) => void;
  onClear: () => void;
  onRandomize: () => void;
}

export function StorybookTemplatePicker({
  open,
  protagonist,
  setting,
  theme,
  selectedTags,
  onToggleOpen,
  onToggleProtagonist,
  onToggleSetting,
  onToggleTheme,
  onClear,
  onRandomize,
}: Props): ReactElement {
  return (
    <div className="rounded-2xl border border-[#2B241E]/12 bg-[#FAF6EE]/70 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          aria-expanded={open}
          onClick={onToggleOpen}
          className="inline-flex items-center gap-1.5 text-sm font-extrabold text-[#2B241E]"
        >
          {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          <span>搭配绘本模板（可选，不选则完全交给 AI 发挥）</span>
        </button>

        <div className="flex flex-wrap items-center gap-1.5">
          {selectedTags.map((tag) => (
            <span
              key={tag}
              className="rounded-full bg-[#F6D58E]/75 px-2.5 py-0.5 text-xs font-extrabold text-[#2B241E]"
            >
              {tag}
            </span>
          ))}
          {selectedTags.length > 0 && (
            <button
              type="button"
              onClick={onClear}
              className="inline-flex items-center gap-0.5 rounded-full border border-[#2B241E]/20 bg-white px-2.5 py-0.5 text-xs font-bold text-[#68594B] hover:bg-[#FFF5EE]"
            >
              <X className="h-3 w-3" /> 清空
            </button>
          )}
          <button
            type="button"
            onClick={onRandomize}
            className="inline-flex items-center gap-1 rounded-full border border-[#2B241E]/20 bg-[#FFFDF8] px-2.5 py-0.5 text-xs font-bold text-[#68594B] hover:bg-[#FFF9EB]"
          >
            <Dice5 className="h-3.5 w-3.5 text-[#D96B43]" /> 随机搭一套
          </button>
        </div>
      </div>

      {open && (
        <div className="mt-3.5 space-y-3 border-t border-[#2B241E]/10 pt-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="w-16 text-xs font-extrabold text-[#68594B]">选主角</span>
            {STORYBOOK_PROTAGONISTS.map((p) => (
              <button
                key={p.id}
                type="button"
                aria-pressed={protagonist === p.id}
                onClick={() => onToggleProtagonist(p.id)}
                className={`tactile-btn inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-sm font-extrabold ${
                  protagonist === p.id
                    ? "border-[#2B241E] bg-[#F6D58E] text-[#2B241E]"
                    : "border-[#2B241E]/20 bg-[#FFFDF8] text-[#2B241E] hover:bg-[#FFF9EB]"
                }`}
              >
                <TokenIllustration iconKey={p.icon} size={26} />
                {p.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="w-16 text-xs font-extrabold text-[#68594B]">选场景</span>
            {STORYBOOK_SETTINGS.map((s) => (
              <button
                key={s.id}
                type="button"
                aria-pressed={setting === s.id}
                onClick={() => onToggleSetting(s.id)}
                className={`tactile-btn rounded-xl px-3 py-1.5 text-sm font-extrabold ${
                  setting === s.id
                    ? "border-[#2B241E] bg-[#F6D58E] text-[#2B241E]"
                    : "border-[#2B241E]/20 bg-[#FFFDF8] text-[#2B241E] hover:bg-[#FFF9EB]"
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="w-16 text-xs font-extrabold text-[#68594B]">选主题</span>
            {STORYBOOK_THEMES.map((t) => (
              <button
                key={t}
                type="button"
                aria-pressed={theme === t}
                onClick={() => onToggleTheme(t)}
                className={`tactile-btn rounded-xl px-3 py-1.5 text-sm font-extrabold ${
                  theme === t
                    ? "border-[#2B241E] bg-[#F6D58E] text-[#2B241E]"
                    : "border-[#2B241E]/20 bg-[#FFFDF8] text-[#2B241E] hover:bg-[#FFF9EB]"
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          <p className="text-[11px] font-semibold text-[#7A6B5C]">
            提示：每一项都可再次点击取消选中；也可只选 1 项再配上一句话让 AI 自由发挥。
          </p>
        </div>
      )}
    </div>
  );
}
