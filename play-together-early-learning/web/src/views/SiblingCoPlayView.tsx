import { ArrowLeft, ArrowLeftRight, Gift, Users } from "lucide-react";
import { type ReactElement, useMemo, useState } from "react";
import { playTapPop } from "../speech/soundEffects";
import type { ChildProfile } from "../types/api";
import { CoPlayQuizPanel } from "../visualizers/coplay/CoPlayQuizPanel";
import { FamilySharedWishPanel } from "../visualizers/coplay/FamilySharedWishPanel";

interface Props {
  childrenList: ChildProfile[];
  consoleLockEnabled: boolean;
  onBack: () => void;
  onStarsUpdated?: () => void;
}

export function SiblingCoPlayView({
  childrenList,
  consoleLockEnabled,
  onBack,
  onStarsUpdated,
}: Props): ReactElement {
  const ordered = useMemo(
    () => [...childrenList].sort((a, b) => b.age_years - a.age_years),
    [childrenList],
  );
  const [teacherId, setTeacherId] = useState(ordered[0]?.id ?? "");
  const [learnerId, setLearnerId] = useState(ordered[1]?.id ?? "");
  const [tab, setTab] = useState<"quiz" | "wish">("quiz");

  const teacher = ordered.find((c) => c.id === teacherId) ?? ordered[0];
  const learner =
    ordered.find((c) => c.id === learnerId && c.id !== teacher?.id) ??
    ordered.find((c) => c.id !== teacher?.id);

  const handleSwap = () => {
    if (!teacher || !learner) return;
    playTapPop();
    setTeacherId(learner.id);
    setLearnerId(teacher.id);
  };

  if (ordered.length < 2 || !teacher || !learner) {
    return (
      <div className="mx-auto max-w-3xl p-6">
        <button
          type="button"
          onClick={onBack}
          className="tactile-btn mb-4 inline-flex items-center gap-1.5 rounded-xl border-[#2B241E]/22 bg-[#FFFDF8] px-4 py-2 text-sm font-extrabold"
        >
          <ArrowLeft className="h-4 w-4" /> 返回门厅
        </button>
        <div className="paper-card rounded-3xl p-8 text-center text-sm font-bold text-[#68594B]">
          需要至少添加 2 位宝贝档案，才能开启姐弟双人共玩桌哦！
        </div>
      </div>
    );
  }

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
          <ArrowLeft className="h-4 w-4" /> 返回门厅
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTab("quiz")}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-extrabold transition ${
              tab === "quiz"
                ? "border-2 border-[#2B241E] bg-[#F6D58E] text-[#2B241E]"
                : "border border-[#2B241E]/18 bg-white text-[#68594B]"
            }`}
          >
            <Users className="h-3.5 w-3.5" /> 小老师考考你
          </button>
          <button
            type="button"
            onClick={() => setTab("wish")}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-extrabold transition ${
              tab === "wish"
                ? "border-2 border-[#2B241E] bg-[#DDF2E5] text-[#225C3E]"
                : "border border-[#2B241E]/18 bg-white text-[#68594B]"
            }`}
          >
            <Gift className="h-3.5 w-3.5" /> 全家合力大心愿
          </button>
        </div>
      </header>

      <section className="paper-card flex flex-wrap items-center justify-between gap-3 rounded-3xl px-5 py-4">
        <div>
          <h1 className="text-xl font-extrabold text-[#2B241E] sm:text-2xl">姐弟一起玩双人桌</h1>
          <p className="mt-1 text-xs font-semibold text-[#68594B]">
            零冲突合作玩法：一起闯关同时拿星星，共同攒满全家大心愿！
          </p>
        </div>

        {tab === "quiz" && (
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="选择小老师"
              value={teacher.id}
              onChange={(e) => {
                const nextT = e.target.value;
                setTeacherId(nextT);
                if (nextT === learner.id) setLearnerId(teacher.id);
              }}
              className="rounded-xl border border-[#2B241E]/20 bg-[#FFF9EA] px-3 py-1.5 text-xs font-extrabold"
            >
              {ordered.map((c) => (
                <option key={c.id} value={c.id}>
                  小老师：{c.display_name}
                </option>
              ))}
            </select>
            <button
              type="button"
              aria-label="互换角色"
              onClick={handleSwap}
              className="flex h-8 w-8 items-center justify-center rounded-full border border-[#2B241E]/20 bg-white text-[#2B241E]"
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
            </button>
            <select
              aria-label="选择小达人"
              value={learner.id}
              onChange={(e) => {
                const nextL = e.target.value;
                setLearnerId(nextL);
                if (nextL === teacher.id) setTeacherId(learner.id);
              }}
              className="rounded-xl border border-[#2B241E]/20 bg-[#F4FBF6] px-3 py-1.5 text-xs font-extrabold"
            >
              {ordered.map((c) => (
                <option key={c.id} value={c.id}>
                  小达人：{c.display_name}
                </option>
              ))}
            </select>
          </div>
        )}
      </section>

      {tab === "quiz" ? (
        <CoPlayQuizPanel
          teacher={teacher}
          learner={learner}
          onStarsUpdated={onStarsUpdated}
        />
      ) : (
        <FamilySharedWishPanel
          consoleLockEnabled={consoleLockEnabled}
          onStarsUpdated={onStarsUpdated}
        />
      )}
    </div>
  );
}
