export interface PictureItem {
  id: string;
  word: string;
  nameZh: string;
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
  { id: "duck", word: "duck", nameZh: "小鸭", iconKey: "duck", cueEn: "Quack, quack! Where is the yellow duck? Tap the duck!" },
  { id: "cat", word: "cat", nameZh: "小猫", iconKey: "cat", cueEn: "Meow, meow! Can you find the cute cat? Tap the cat!" },
  { id: "dog", word: "dog", nameZh: "小狗", iconKey: "dog", cueEn: "Woof, woof! Point to the happy dog! Dog!" },
  { id: "frog", word: "frog", nameZh: "青蛙", iconKey: "frog", cueEn: "Ribbit, ribbit! Where is the green frog? Tap the frog!" },
  { id: "bear", word: "bear", nameZh: "小熊", iconKey: "bear", cueEn: "Grrr! Look for the big brown bear! Bear!" },
  { id: "rabbit", word: "rabbit", nameZh: "兔子", iconKey: "rabbit", cueEn: "Hop, hop! Find the cute pink rabbit! Rabbit!" },
  { id: "apple", word: "apple", nameZh: "苹果", iconKey: "apple", cueEn: "Yummy! Where is the red apple? Tap the apple!" },
  { id: "banana", word: "banana", nameZh: "香蕉", iconKey: "banana", cueEn: "Yummy! Can you touch the yellow banana? Banana!" },
  { id: "car", word: "car", nameZh: "小汽车", iconKey: "car", cueEn: "Vroom, vroom! Find the little blue car! Car!" },
  { id: "bus", word: "bus", nameZh: "巴士", iconKey: "bus", cueEn: "Beep, beep! Tap the big yellow bus! Bus!" },
  { id: "sun", word: "sun", nameZh: "太阳", iconKey: "sun", cueEn: "Look up! Where is the bright warm sun? Sun!" },
  { id: "star", word: "star", nameZh: "星星", iconKey: "star", cueEn: "Twinkle, twinkle! Tap the shiny yellow star! Star!" },
];

export const RHYTHM_CHANTS: RhythmChant[] = [
  {
    id: "chant_frog",
    titleZh: "青蛙跳一跳",
    iconKey: "frog",
    bg: "#EBF7F0",
    chantEn: "Green frog, green frog, jump, jump, jump! One, two, three, jump!",
    actionTipZh: "让两根手指扮青蛙，在手心里轻轻跳一跳。",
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
    titleZh: "拍拍手，挥挥手",
    iconKey: "clap",
    bg: "#FFF5EE",
    chantEn: "Clap your hands! Clap, clap, clap! Wave your hands! Wave, wave, wave! Now STOP!",
    actionTipZh: "拍拍手、挥挥手，听到 STOP 就把小手藏起来。",
  },
  {
    id: "chant_bear",
    titleZh: "大熊咚咚走",
    iconKey: "bear",
    bg: "#FFF8EB",
    chantEn: "Big brown bear, stomp, stomp, stomp! Sleepy bear, shhh, go to sleep!",
    actionTipZh: "双手轮流轻拍膝盖学大熊走路，听到 sleep 就假装睡觉。",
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

export function buildListenRound(excludeId?: string, firstTryStreak = 0): ListenRound {
  const candidates = TODDLER_PICTURES.filter((p) => p.id !== excludeId);
  const target = candidates[Math.floor(Math.random() * candidates.length)];
  const pool = TODDLER_PICTURES.filter((p) => p.id !== target.id);
  const choices = [target];
  const count = firstTryStreak >= 2 ? 3 : 2;
  while (choices.length < count) {
    const [item] = pool.splice(Math.floor(Math.random() * pool.length), 1);
    choices.splice(Math.floor(Math.random() * (choices.length + 1)), 0, item);
  }
  return { target, choices };
}
