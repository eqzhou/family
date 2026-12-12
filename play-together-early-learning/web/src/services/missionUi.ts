import type { MissionStep, StepSubmissionResult, TimeGateState } from "../types/api";

export interface MissionAudio {
  text: string;
  lang: "zh-CN" | "en-US";
  style?: string;
}

export function getQuestion(step: MissionStep) {
  const activity = step.english_activity;
  if (activity) {
    const style = activity.kind === "cvc_blend" ? "phonics_clear" : activity.kind === "micro_story" ? "story_en" : "auto";
    return {
      caption: activity.coach_intro_zh,
      audio: { text: activity.spoken_english, lang: "en-US" as const, style },
    };
  }
  const caption = step.math_problem?.prompt_zh ?? step.buggy_robot?.intro_voice_zh ?? "";
  return { caption, audio: { text: caption, lang: "zh-CN" as const } };
}

export function feedbackAudio(result: StepSubmissionResult): MissionAudio[] {
  const clips: MissionAudio[] = [];
  if (result.coach_feedback_zh) clips.push({ text: result.coach_feedback_zh, lang: "zh-CN" });
  if (result.spoken_english_replay && (result.correct || result.step_completed)) {
    const target = { text: result.spoken_english_replay, lang: "en-US" as const };
    if (result.correct) clips.unshift(target);
    else clips.push(target);
  }
  return clips;
}

export function withCompletedStep(steps: MissionStep[], index: number, correct: boolean): MissionStep[] {
  return steps.map((step, i) => i === index
    ? { ...step, completed: true, outcome: correct ? "correct" : "guided" }
    : step);
}

export interface ReviewItem {
  id: string;
  icon: string;
  title: string;
  detail: string;
  audio: MissionAudio[];
  guided: boolean;
}

export function getReviewItem(step: MissionStep): ReviewItem | null {
  if (!step.completed || step.outcome === "skipped") return null;
  const base = { id: step.step_id, guided: step.outcome === "guided" };
  const act = step.english_activity;
  if (act?.kind === "micro_story") {
    const pages = act.story_pages.filter((page) => page.english_text.trim());
    if (!pages.length) return null;
    return {
      ...base, title: "英语小绘本", icon: pages[0].icon_key, detail: pages[0].english_text,
      audio: pages.map((page) => ({ text: page.english_text, lang: "en-US", style: "story_en" })),
    };
  }
  if (act) {
    const card = act.cvc_target ?? act.options.find((item) => item.id === act.answer_word_id);
    if (!card) return null;
    const wordClip: MissionAudio = act.kind === "cvc_blend"
      ? { text: card.word, lang: "en-US", style: "phonics_clear" }
      : { text: card.word, lang: "en-US" };
    return {
      ...base, title: card.word, icon: card.icon_key, detail: act.spoken_english,
      audio: [wordClip, getQuestion(step).audio],
    };
  }
  const robot = step.buggy_robot;
  if (robot) {
    return {
      ...base, title: "帮波波找一找", icon: "robot_bobo", detail: robot.explain_fix_zh,
      audio: [{ text: robot.explain_fix_zh, lang: "zh-CN" }],
    };
  }
  const problem = step.math_problem;
  if (!problem) return null;
  const pattern = problem.visual_spec.kind === "pattern_train";
  const explanation = problem.socratic_hints?.at(-1)?.trim();
  const detail = explanation || (pattern ? problem.prompt_zh : `答案是${problem.expected_answer}。`);
  return {
    ...base, title: problem.skill_title_zh,
    icon: pattern ? problem.expected_answer : problem.visual_spec.icon_key,
    detail, audio: [{ text: detail, lang: "zh-CN" }],
  };
}

export function isWindDownGate(gate: TimeGateState | null): boolean {
  if (!gate || gate.locked || gate.effective_limit_seconds <= 0) return false;
  return gate.remaining_seconds > 0 && gate.remaining_seconds <= 120;
}

export function recommendEyeCareSeconds(ageYears: number): number {
  if (!Number.isFinite(ageYears) || ageYears < 4.5) return 900;
  if (ageYears <= 7) return 1200;
  return 1800;
}

export interface RealWorldTransferTip {
  title: string;
  promptZh: string;
}

export function buildRealWorldTransferTip(steps: MissionStep[]): RealWorldTransferTip {
  const completed = steps.filter((s) => s.completed && s.outcome !== "skipped");
  const firstEnglish = completed.find((s) => s.english_activity);
  if (firstEnglish?.english_activity) {
    const act = firstEnglish.english_activity;
    if (act.kind === "micro_story") {
      return {
        title: "离开屏幕 · 1 分钟小故事家",
        promptZh: "合上屏幕，把刚才小绘本里最喜欢的一幕用自己的话讲给爸爸妈妈听吧！",
      };
    }
    const word =
      act.cvc_target?.word ??
      act.options.find((o) => o.id === act.answer_word_id)?.word ??
      act.answer_word_id;
    return {
      title: "离开屏幕 · 生活寻宝小挑战",
      promptZh: `去房间里找一找和「${word}」有关的物品或动作，指给家人看并大声念出来吧！`,
    };
  }

  const hasRobot = completed.some((s) => s.buggy_robot);
  if (hasRobot) {
    return {
      title: "离开屏幕 · 费曼小老师时间",
      promptZh: "去考考爸爸妈妈一道小算式，给他们讲讲刚才迷糊机器人波波错在哪里啦！",
    };
  }

  const firstMath = completed.find((s) => s.math_problem)?.math_problem;
  if (firstMath?.visual_spec.kind === "number_bond") {
    return {
      title: "离开屏幕 · 实物分一分",
      promptZh: `拿 ${firstMath.visual_spec.whole} 块积木或水果分进左右两只手，考考家人一只手藏了几个吧！`,
    };
  }
  if (firstMath?.visual_spec.kind === "pattern_train") {
    return {
      title: "离开屏幕 · 餐桌排规律",
      promptZh: "用家里的勺子和筷子（或两种颜色积木）交替排一列规律小火车给爸妈猜吧！",
    };
  }
  return {
    title: "离开屏幕 · 护眼与生活小延伸",
    promptZh: "走到窗边看看远处的绿树，再拿身边的玩具或水果和家人数一数、击个掌吧！",
  };
}
