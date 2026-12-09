import { Wand2 } from "lucide-react";
import { type ReactElement, useState } from "react";
import { TokenIllustration } from "./SvgIcons";

const PROTAGONISTS = [
  { id: "two fluffy yellow ducklings", label: "两只小黄鸭", icon: "duck" },
  { id: "a cute pink-eared rabbit", label: "粉耳朵小兔", icon: "rabbit" },
  { id: "a friendly baby green dinosaur", label: "好奇小恐龙", icon: "dino" },
  { id: "a cozy brown bear cub", label: "红围巾小熊", icon: "bear" },
  { id: "a cheerful orange kitten", label: "爱笑小橘猫", icon: "cat" },
  { id: "a brave little puppy", label: "勇敢小狗狗", icon: "dog" },
] as const;

const SETTINGS = [
  { id: "by a sunny lotus pond", label: "阳光荷花池" },
  { id: "in a magical rainbow forest", label: "彩虹蘑菇森林" },
  { id: "on a soft marshmallow cloud island", label: "软绵绵云朵岛" },
  { id: "in a cozy woodland treehouse", label: "森林小树屋" },
] as const;

const THEMES = [
  "快乐分享好东西",
  "勇敢尝试第一次",
  "晚安月亮哄睡故事",
  "姐弟手拉手大冒险",
  "认识颜色与数数寻宝",
] as const;

export interface StorybookCreateDraft {
  protagonist: string;
  setting: string;
  theme: string;
  customIdea: string;
}

interface Props {
  creating: boolean;
  errorMsg: string;
  onSubmit: (draft: StorybookCreateDraft) => void;
}

export function StorybookCreatorPanel({ creating, errorMsg, onSubmit }: Props): ReactElement {
  const [protagonist, setProtagonist] = useState<string>(PROTAGONISTS[0].id);
  const [setting, setSetting] = useState<string>(SETTINGS[0].id);
  const [theme, setTheme] = useState<string>(THEMES[0]);
  const [customIdea, setCustomIdea] = useState<string>("");

  return (
    <section className="flex flex-col gap-4 rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] p-6">
      <div>
        <h2 className="text-xl font-extrabold text-[#2B241E]">
          定制专属绘本 · 按故事长短智能拆页配画
        </h2>
        <p className="mt-1 text-xs font-semibold text-[#68594B]">
          先构思完整故事，再按实际画面转场自动拆为 3–10 页，后台四通道并发绘制水彩插画
        </p>
      </div>

      <div className="space-y-3 rounded-2xl bg-[#FAF6EE] p-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="w-16 text-xs font-extrabold text-[#68594B]">选主角</span>
          {PROTAGONISTS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setProtagonist(p.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl border-2 border-[#2B241E] px-3 py-1.5 text-sm font-extrabold transition ${
                protagonist === p.id ? "bg-[#F6D58E]" : "bg-[#FFFDF8] hover:bg-[#FFF9EB]"
              }`}
            >
              <TokenIllustration iconKey={p.icon} size={28} />
              {p.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="w-16 text-xs font-extrabold text-[#68594B]">选场景</span>
          {SETTINGS.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setSetting(s.id)}
              className={`rounded-xl border-2 border-[#2B241E] px-3 py-1.5 text-sm font-extrabold transition ${
                setting === s.id ? "bg-[#F6D58E]" : "bg-[#FFFDF8] hover:bg-[#FFF9EB]"
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="w-16 text-xs font-extrabold text-[#68594B]">选主题</span>
          {THEMES.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTheme(t)}
              className={`rounded-xl border-2 border-[#2B241E] px-3 py-1.5 text-sm font-extrabold transition ${
                theme === t ? "bg-[#F6D58E]" : "bg-[#FFFDF8] hover:bg-[#FFF9EB]"
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        <textarea
          rows={3}
          value={customIdea}
          onChange={(e) => setCustomIdea(e.target.value)}
          placeholder="可选：写一句小愿望，或直接粘贴一整段你想讲给孩子听的故事正文——AI 会按故事实际情节长度自动拆成合适的页数并逐页画出来"
          className="mt-1 w-full rounded-xl border-2 border-[#2B241E]/25 bg-white px-3.5 py-2.5 text-sm font-semibold leading-relaxed"
        />
      </div>

      {errorMsg && (
        <p className="rounded-xl bg-[#FFF5EE] px-4 py-2.5 text-sm font-bold text-[#D96B43]">
          {errorMsg}
        </p>
      )}

      <button
        type="button"
        disabled={creating}
        onClick={() =>
          onSubmit({
            protagonist,
            setting,
            theme,
            customIdea: customIdea.trim(),
          })
        }
        className="inline-flex items-center justify-center gap-2 self-center rounded-full border-2 border-[#2B241E] bg-[#D96B43] px-8 py-3.5 text-base font-extrabold text-white shadow-[0_4px_14px_rgba(217,107,67,0.28)] transition hover:scale-105 disabled:opacity-60"
      >
        <Wand2 className="h-5 w-5" />
        {creating ? "正在构思故事与智能拆页分镜（约 5 秒）..." : "智能拆页生成短篇绘本故事！"}
      </button>
    </section>
  );
}
