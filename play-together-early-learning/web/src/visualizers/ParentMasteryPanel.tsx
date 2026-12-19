import { Pin, Printer, Star } from "lucide-react";
import { type ReactElement, useState } from "react";
import { buildReviewDueLookup, reviewReasonTag } from "../services/weeklySummaryUi";
import type { MasteryRecord, ReviewQueueSummary } from "../types/api";
import type { ParentActionOverview, VocabMatrixItem } from "../types/learning";

const SKILL_TITLE_ZH: Record<string, string> = {
  count_1_5: "1–5 点数", subitize_5: "五格一眼识数", flash_subitize: "快闪识数",
  compare_amount: "比多比少", compare_diff: "排队比多几", pattern_ab: "规律小火车",
  count_6_10: "6–10 十格阵", bonds_5: "5 的分合", bonds_10: "凑 10 分合",
  plate_split: "自由分盘", add_sub_10: "10 以内加减", place_value_20: "11–20 十进位",
  number_line_hop: "青蛙跳数轴", number_line_estimate: "数轴估位雷达", make_ten_add: "凑十法进位加",
  break_ten_sub: "破十法退位减", mini_shop_coins: "小商店凑钱找零", balance_logic: "天平推理",
  balance_substitute: "天平等量代换", word_problem_1step: "一步应用题", word_problem_2step: "两步应用题",
  reverse_story: "逆向求原来", fair_share: "公平分一半", fair_share_groups: "多份公平分",
  ordinal_queue: "排队第几个", symmetry_mirror: "镜像对称画", clock_time: "魔法小闹钟",
  hundred_skip: "百数表跳数", toddler_feed: "喂小恐龙取物", toddler_sort: "多维分类装篮",
  toddler_size: "大小排排队", toddler_shape: "图形与方位", toddler_position: "小猫躲猫猫方位",
  buggy_robot_audit: "抓迷糊机器人", magic_canvas_prompting: "神笔魔法画", micro_story: "英语绘本共读",
  magic_canvas: "英语画笔练习", living_room_en_tpr: "客厅动作听指令", illustrated_storybook: "AI 短篇绘本",
  phonemic_rhyme: "英语音素磨耳朵", phonics_letters: "26 字母自然音", cvc_word_family: "CVC 词族拼读",
  sight_words_build: "高频词造句", roleplay_theater: "AI 森林英语对话", toddler_en_listen: "宝宝纯图听音",
  toddler_en_chant: "宝宝英语歌谣",
};

const ENGLISH_LAB_SKILL_IDS = new Set([
  "phonemic_rhyme", "phonics_letters", "cvc_word_family", "sight_words_build",
  "roleplay_theater", "toddler_en_listen", "toddler_en_chant", "illustrated_storybook",
  "micro_story", "magic_canvas",
]);

function labelForSkill(skillId: string): string {
  if (SKILL_TITLE_ZH[skillId]) return SKILL_TITLE_ZH[skillId];
  if (skillId.startsWith("living_room_en_")) return "客厅实景英语卡";
  if (skillId.startsWith("living_room_")) return "客厅实景数学卡";
  return skillId;
}

const MATRIX_FILTER_LABELS: Record<"all" | "needs_review" | "practicing" | "mastered", string> = {
  all: "全部词",
  needs_review: "易错待复习",
  practicing: "练习中",
  mastered: "已熟练",
};

interface Props {
  masteryList: MasteryRecord[];
  reviewQueue?: ReviewQueueSummary | null;
  actionOverview?: ParentActionOverview | null;
  onPrioritizeReview?: (domain: "math" | "english", skillId: string) => Promise<void>;
  onOpenWeakPrintable?: () => void;
}

export function ParentMasteryPanel({
  masteryList,
  reviewQueue = null,
  actionOverview = null,
  onPrioritizeReview,
  onOpenWeakPrintable,
}: Props): ReactElement | null {
  const [expanded, setExpanded] = useState(false);
  const [matrixOpen, setMatrixOpen] = useState(false);
  const [matrixFilter, setMatrixFilter] = useState<"all" | "needs_review" | "practicing" | "mastered">("all");
  const [busyKey, setBusyKey] = useState("");
  if (masteryList.length === 0 && !actionOverview) return null;

  const dueLookup = buildReviewDueLookup(reviewQueue);
  const isEnglishLabSkill = (m: MasteryRecord) =>
    m.domain === "english" && (ENGLISH_LAB_SKILL_IDS.has(m.skill_id) || m.skill_id.startsWith("living_room_en_"));

  const skillBadges = masteryList
    .filter((m) => m.domain !== "english" || isEnglishLabSkill(m))
    .sort((a, b) => {
      const aDue = dueLookup.get(`${a.domain}:${a.skill_id}`)?.priority_score ?? 0;
      const bDue = dueLookup.get(`${b.domain}:${b.skill_id}`)?.priority_score ?? 0;
      return bDue - aDue || Number(b.needs_review) - Number(a.needs_review) || b.level - a.level;
    });
  const visibleBadges = expanded ? skillBadges : skillBadges.slice(0, 12);
  const hiddenCount = Math.max(0, skillBadges.length - visibleBadges.length);
  const weakItems = [
    ...(actionOverview?.weak_math_skills ?? []),
    ...(actionOverview?.weak_phonics_skills ?? []),
  ];
  const vocabMatrix: VocabMatrixItem[] = actionOverview?.vocab_matrix ?? [];
  const filteredMatrix = vocabMatrix.filter((w) => matrixFilter === "all" ? true : w.status === matrixFilter);

  const handlePin = async (domain: "math" | "english", skillId: string) => {
    if (!onPrioritizeReview || busyKey) return;
    const key = `${domain}:${skillId}`;
    setBusyKey(key);
    try {
      await onPrioritizeReview(domain, skillId);
    } finally {
      setBusyKey("");
    }
  };

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-[#2B241E]/12 bg-[#FAF6EE]/70 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-extrabold text-[#68594B]">
        <span>技能成长勋章与行动台</span>
        <div className="flex flex-wrap items-center gap-1.5">
          {reviewQueue && reviewQueue.due_total > 0 && (
            <span className="rounded-full bg-[#FCE8B2] px-2.5 py-0.5 text-[#7D520A]">
              今日到期 {reviewQueue.due_total} 项
            </span>
          )}
          {actionOverview && (
            <span className="rounded-full bg-[#EBF3FA] px-2.5 py-0.5 text-[#204E7A]">
              词库：熟练 {actionOverview.vocab_summary.mastered} · 练习 {actionOverview.vocab_summary.practicing} · 待巩固 {actionOverview.vocab_summary.needs_review}
            </span>
          )}
          {onOpenWeakPrintable && (
            <button
              type="button"
              onClick={onOpenWeakPrintable}
              className="inline-flex items-center gap-1 rounded-full border border-[#D96B43]/40 bg-[#FFF5EE] px-2.5 py-0.5 text-[11px] font-extrabold text-[#9C441F] hover:bg-[#FFEDE4]"
            >
              <Printer className="h-3 w-3" /> 仅打印薄弱项练习纸
            </button>
          )}
        </div>
      </div>

      {skillBadges.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {visibleBadges.map((rec) => {
            const stars = Math.max(rec.correct_attempts > 0 ? 1 : 0, rec.level);
            const dueItem = dueLookup.get(`${rec.domain}:${rec.skill_id}`);
            const isStruggled = rec.needs_review || dueItem?.due_reason === "struggled";
            const isScheduledDue = Boolean(dueItem) && !isStruggled;
            return (
              <span
                key={`${rec.domain}:${rec.skill_id}`}
                className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-xs font-bold ${
                  isStruggled ? "border-[#D96B43] bg-[#FFF5EE] text-[#9C441F]"
                    : isScheduledDue ? "border-[#D89216]/70 bg-[#FFF9EA] text-[#7D520A]"
                    : rec.level >= 2 ? "border-[#388660]/50 bg-[#EBF7F0] text-[#225C3E]"
                    : "border-[#2B241E]/15 bg-white text-[#2B241E]"
                }`}
              >
                <span>{labelForSkill(rec.skill_id)}</span>
                <span className="inline-flex items-center">
                  {[1, 2, 3].map((i) => (
                    <Star key={i} className={`h-3 w-3 ${i <= stars ? "fill-[#D89216] text-[#D89216]" : "text-[#2B241E]/15"}`} />
                  ))}
                </span>
                {(isStruggled || dueItem) && (
                  <span className={`rounded px-1 text-[10px] font-extrabold text-white ${isStruggled ? "bg-[#D96B43]" : "bg-[#D89216]"}`}>
                    {dueItem ? reviewReasonTag(dueItem.due_reason) : "巩固"}
                  </span>
                )}
              </span>
            );
          })}
          {hiddenCount > 0 && (
            <button type="button" onClick={() => setExpanded(true)} className="rounded-xl border bg-[#FFFDF8] px-2.5 py-1 text-xs font-extrabold text-[#68594B]">
              + 展开其余 {hiddenCount} 项
            </button>
          )}
          {expanded && skillBadges.length > 12 && (
            <button type="button" onClick={() => setExpanded(false)} className="rounded-xl border bg-[#FFFDF8] px-2.5 py-1 text-xs font-bold text-[#68594B]">
              收起
            </button>
          )}
        </div>
      )}

      {weakItems.length > 0 && (
        <div className="rounded-xl border border-[#D96B43]/25 bg-[#FFF9F4] p-2.5 text-xs">
          <p className="mb-1.5 font-extrabold text-[#9C441F]">数学与拼读薄弱项明细</p>
          <div className="flex flex-wrap gap-1.5">
            {weakItems.slice(0, 8).map((item) => (
              <span key={`${item.domain}:${item.skill_id}`} className="inline-flex items-center gap-1.5 rounded-full border border-[#D96B43]/30 bg-white px-2.5 py-1 font-bold text-[#43372C]">
                <span>{item.label}（连错 {item.wrong_streak}）</span>
                {onPrioritizeReview && !item.needs_review && (
                  <button
                    type="button"
                    disabled={busyKey === `${item.domain}:${item.skill_id}`}
                    onClick={() => void handlePin(item.domain, item.skill_id)}
                    className="inline-flex items-center gap-0.5 rounded-full bg-[#D96B43] px-2 py-0.5 text-[10px] font-extrabold text-white disabled:opacity-50"
                  >
                    <Pin className="h-2.5 w-2.5" /> 加入今日优先复习
                  </button>
                )}
                {item.needs_review && (
                  <span className="rounded-full bg-[#FCE8B2] px-1.5 py-0.5 text-[10px] font-extrabold text-[#7D520A]">已在优先队列</span>
                )}
              </span>
            ))}
          </div>
        </div>
      )}

      {vocabMatrix.length > 0 && (
        <div className="border-t border-[#2B241E]/10 pt-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              aria-expanded={matrixOpen}
              onClick={() => setMatrixOpen((v) => !v)}
              className="text-xs font-extrabold text-[#204E7A] hover:underline"
            >
              {matrixOpen ? "收起全部词汇掌握矩阵" : `展开全部 ${vocabMatrix.length} 词掌握矩阵`}
            </button>
            {matrixOpen && (
              <div className="flex flex-wrap gap-1">
                {(Object.keys(MATRIX_FILTER_LABELS) as Array<keyof typeof MATRIX_FILTER_LABELS>).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setMatrixFilter(k)}
                    className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${matrixFilter === k ? "border-[#2B241E] bg-[#F6D58E]" : "border-[#2B241E]/15 bg-white"}`}
                  >
                    {MATRIX_FILTER_LABELS[k]}
                  </button>
                ))}
              </div>
            )}
          </div>
          {matrixOpen && (
            <div className="mt-2 grid max-h-60 grid-cols-2 gap-1.5 overflow-y-auto sm:grid-cols-4">
              {filteredMatrix.map((w) => (
                <div
                  key={w.id}
                  className={`flex items-center justify-between gap-1 rounded-lg border px-2 py-1 text-[11px] font-bold ${
                    w.status === "needs_review" ? "border-[#D96B43]/60 bg-[#FFF5EE] text-[#9C441F]"
                      : w.status === "mastered" ? "border-[#388660]/40 bg-[#EDF9F2] text-[#225C3E]"
                      : w.status === "practicing" ? "border-[#D89216]/40 bg-[#FEF6E0] text-[#7D520A]"
                      : "border-[#2B241E]/10 bg-white text-[#7A6B5C]"
                  }`}
                >
                  <span className="truncate">{w.word}</span>
                  {onPrioritizeReview && w.status !== "needs_review" ? (
                    <button
                      type="button"
                      title="加入今日优先复习"
                      disabled={busyKey === `english:${w.id}`}
                      onClick={() => void handlePin("english", w.id)}
                      className="shrink-0 rounded bg-white/90 px-1 py-0.5 text-[9px] text-[#2B241E] ring-1 ring-[#2B241E]/15"
                    >
                      复习
                    </button>
                  ) : (
                    <span className="shrink-0 text-[9px]">{w.status === "needs_review" ? "待复习" : `L${w.level}`}</span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
