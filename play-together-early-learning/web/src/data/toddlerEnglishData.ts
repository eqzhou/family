export interface PictureItem {
  id: string;
  word: string;
  iconKey: string;
  cueEn: string;
}

export interface RhythmChant {
  id: string;
  titleZh: string;
  iconKey: string;
  bg: string;
  chantEn: string;
  actionTipZh: string;
}

export interface ListenRound {
  target: PictureItem;
  choices: PictureItem[];
}

export const TODDLER_PICTURES: PictureItem[] = [
  { id: "duck", word: "duck", iconKey: "duck", cueEn: "Quack, quack! Where is the yellow duck? Tap the duck!" },
  { id: "cat", word: "cat", iconKey: "cat", cueEn: "Meow, meow! Can you find the cute cat? Tap the cat!" },
  { id: "dog", word: "dog", iconKey: "dog", cueEn: "Woof, woof! Point to the happy dog! Dog!" },
  { id: "frog", word: "frog", iconKey: "frog", cueEn: "Ribbit, ribbit! Where is the green frog? Tap the frog!" },
  { id: "bear", word: "bear", iconKey: "bear", cueEn: "Grrr! Look for the big brown bear! Bear!" },
  { id: "rabbit", word: "rabbit", iconKey: "rabbit", cueEn: "Hop, hop! Find the cute pink rabbit! Rabbit!" },
  { id: "apple", word: "apple", iconKey: "apple", cueEn: "Yummy! Where is the red apple? Tap the apple!" },
  { id: "banana", word: "banana", iconKey: "banana", cueEn: "Yummy! Can you touch the yellow banana? Banana!" },
  { id: "car", word: "car", iconKey: "car", cueEn: "Vroom, vroom! Find the little blue car! Car!" },
  { id: "bus", word: "bus", iconKey: "bus", cueEn: "Beep, beep! Tap the big yellow bus! Bus!" },
  { id: "sun", word: "sun", iconKey: "sun", cueEn: "Look up! Where is the bright warm sun? Sun!" },
  { id: "star", word: "star", iconKey: "star", cueEn: "Twinkle, twinkle! Tap the shiny yellow star! Star!" },
];

export const RHYTHM_CHANTS: RhythmChant[] = [
  {
    id: "chant_frog",
    titleZh: "青蛙跳一跳",
    iconKey: "frog",
    bg: "#EBF7F0",
    chantEn: "Green frog, green frog, jump, jump, jump! One, two, three, jump up high!",
    actionTipZh: "和弟弟一起蹲下学青蛙高高跳 3 次！",
  },
  {
    id: "chant_duck",
    titleZh: "小黄鸭游泳",
    iconKey: "duck",
    bg: "#FEFCE8",
    chantEn: "Yellow duck, yellow duck, quack, quack, quack! Swim, swim, swim in the sunny pond!",
    actionTipZh: "挥舞小手臂学小黄鸭划水，一起喊 Quack Quack！",
  },
  {
    id: "chant_clap",
    titleZh: "拍手转个圈",
    iconKey: "clap",
    bg: "#FFF5EE",
    chantEn: "Clap your hands! Clap, clap, clap! Spin around! Spin, spin, spin! Now STOP!",
    actionTipZh: "拍拍手、转个圈，听到 STOP 瞬间定住变木头人！",
  },
  {
    id: "chant_bear",
    titleZh: "大熊咚咚走",
    iconKey: "bear",
    bg: "#FFF8EB",
    chantEn: "Big brown bear, stomp, stomp, stomp! Sleepy bear, shhh, go to sleep!",
    actionTipZh: "重重踏步学大熊走路，听到 sleep 立刻假装闭眼睡觉！",
  },
  {
    id: "chant_bus",
    titleZh: "小巴士嘀嘀",
    iconKey: "bus",
    bg: "#EFF6FF",
    chantEn: "Yellow bus, beep, beep, beep! Wheels go round and round, all through the town!",
    actionTipZh: "双手在胸前转圈当车轮，大喊 Beep Beep 按喇叭！",
  },
  {
    id: "chant_star",
    titleZh: "闪闪小星星",
    iconKey: "star",
    bg: "#F5F3FF",
    chantEn: "Twinkle, twinkle, little star! Open and shut your hands! Goodnight, sweet star!",
    actionTipZh: "张开再握紧小手一闪一闪，超适合睡前哄睡！",
  },
];

export function buildListenRound(excludeId?: string): ListenRound {
  const candidates = TODDLER_PICTURES.filter((p) => p.id !== excludeId);
  const target =
    candidates[Math.floor(Math.random() * candidates.length)] ?? TODDLER_PICTURES[0];
  const distractors = TODDLER_PICTURES.filter((p) => p.id !== target.id)
    .sort(() => Math.random() - 0.5)
    .slice(0, 2);
  const choices = [target, ...distractors].sort(() => Math.random() - 0.5);
  return { target, choices };
}
