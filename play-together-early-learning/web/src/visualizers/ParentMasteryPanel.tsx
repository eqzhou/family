import { Star } from "lucide-react";
import type { ReactElement } from "react";
import type { MasteryRecord } from "../types/api";

const SKILL_TITLE_ZH: Record<string, string> = {
  count_1_5: "1–5 点数",
  subitize_5: "五格一眼识数",
  flash_subitize: "快闪识数",
  compare_amount: "比多比少",
  compare_diff: "排队比多几",
  pattern_ab: "规律小火车",
  count_6_10: "6–10 十格阵",
  bonds_5: "5 的分合",
  bonds_10: "凑 10 分合",
  plate_split: "自由分盘",
  add_sub_10: "10 以内加减",
  place_value_20: "11–20 十进位",
  number_line_hop: "青蛙跳数轴",
  make_ten_add: "凑十法进位加",
  break_ten_sub: "破十法退位减",
  mini_shop_coins: "小商店凑钱找零",
  balance_logic: "天平推理",
  word_problem_1step: "一步应用题",
  reverse_story: "逆向求原来",
  fair_share: "公平分一半",
  ordinal_queue: "排队第几个",
  symmetry_mirror: "镜像对称画",
  clock_time: "魔法小闹钟",
  hundred_skip: "百数表跳数",
  toddler_feed: "喂小恐龙取物",
  toddler_sort: "多维分类装篮",
  toddler_size: "大小排排队",
  toddler_shape: "图形与方位",
  buggy_robot_audit: "抓迷糊机器人",
  magic_canvas_prompting: "神笔魔法画",
  illustrated_storybook: "AI 短篇绘本",
  phonemic_rhyme: "英语音素磨耳朵",
  phonics_letters: "26 字母自然音",
  cvc_word_family: "CVC 词族拼读",
  sight_words_build: "高频词造句",
  roleplay_theater: "AI 森林英语对话",
  toddler_en_listen: "宝宝纯图听音",
  toddler_en_chant: "宝宝英语歌谣",
};

const ENGLISH_LAB_SKILL_IDS = new Set([
  "phonemic_rhyme",
  "phonics_letters",
  "cvc_word_family",
  "sight_words_build",
  "roleplay_theater",
  "toddler_en_listen",
  "toddler_en_chant",
  "illustrated_storybook",
]);

function labelForSkill(skillId: string): string {
  if (SKILL_TITLE_ZH[skillId]) return SKILL_TITLE_ZH[skillId];
  if (skillId.startsWith("living_room_en_")) return "客厅实景英语卡";
  if (skillId.startsWith("living_room_")) return "客厅实景数学卡";
  return skillId;
}

interface Props {
  masteryList: MasteryRecord[];
}

export function ParentMasteryPanel({ masteryList }: Props): ReactElement | null {
  if (masteryList.length === 0) return null;

  const isEnglishLabSkill = (m: MasteryRecord) =>
    m.domain === "english" &&
    (ENGLISH_LAB_SKILL_IDS.has(m.skill_id) || m.skill_id.startsWith("living_room_en_"));

  const skillBadges = masteryList
    .filter((m) => m.domain !== "english" || isEnglishLabSkill(m))
    .sort((a, b) => Number(b.needs_review) - Number(a.needs_review) || b.level - a.level);
  const engVocabRecords = masteryList.filter(
    (m) => m.domain === "english" && !isEnglishLabSkill(m),
  );
  const engMastered = engVocabRecords.filter((m) => m.level >= 1).length;

  return (
    <div className="flex flex-col gap-2 rounded-2xl border border-[#2B241E]/12 bg-[#FAF6EE]/70 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-extrabold text-[#68594B]">
        <span>技能成长勋章（数学 / 英语拼读与对话）</span>
        {engVocabRecords.length > 0 && (
          <span className="rounded-full bg-[#EBF3FA] px-2.5 py-0.5 text-[#204E7A]">
            英语词库：接触 {engVocabRecords.length} 词 · 熟练 {engMastered} 词
          </span>
        )}
      </div>

      {skillBadges.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {skillBadges.slice(0, 14).map((rec) => {
            const stars = Math.max(rec.correct_attempts > 0 ? 1 : 0, rec.level);
            return (
              <span
                key={`${rec.domain}:${rec.skill_id}`}
                className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-xs font-bold ${
                  rec.needs_review
                    ? "border-[#D96B43] bg-[#FFF5EE] text-[#9C441F]"
                    : rec.level >= 2
                      ? "border-[#388660]/50 bg-[#EBF7F0] text-[#225C3E]"
                      : "border-[#2B241E]/15 bg-white text-[#2B241E]"
                }`}
              >
                <span>{labelForSkill(rec.skill_id)}</span>
                <span className="inline-flex items-center">
                  {[1, 2, 3].map((i) => (
                    <Star
                      key={i}
                      className={`h-3 w-3 ${
                        i <= stars ? "fill-[#D89216] text-[#D89216]" : "text-[#2B241E]/15"
                      }`}
                    />
                  ))}
                </span>
                {rec.needs_review && (
                  <span className="rounded bg-[#D96B43] px-1 text-[10px] font-extrabold text-white">
                    巩固
                  </span>
                )}
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
}
