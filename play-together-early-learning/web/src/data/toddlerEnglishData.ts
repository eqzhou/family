export type ToddlerPackId = "animals" | "fruit_color" | "body" | "vehicles" | "bedtime";

export interface ToddlerScenePack {
  id: ToddlerPackId;
  labelZh: string;
  iconKey: string;
  badgeEmoji: string;
  accentBg: string;
}

export interface PictureItem {
  id: string;
  wordId: string;
  packId: ToddlerPackId;
  word: string;
  nameZh: string;
  iconKey: string;
  badgeEmoji?: string;
  cueEn: string;
  gentleRetryEn: string;
  imitatePromptZh: string;
  imitateEn: string;
}

export interface RhythmChant {
  id: string;
  titleZh: string;
  iconKey: string;
  bg: string;
  chantEn: string;
  actionTipZh: string;
  beats: number;
  bpm: number;
  bedtimeFriendly?: boolean;
}

export interface ListenRound {
  target: PictureItem;
  choices: PictureItem[];
}

export const TODDLER_SCENE_PACKS: ToddlerScenePack[] = [
  { id: "animals", labelZh: "动物叫声", iconKey: "duck", badgeEmoji: "🐾", accentBg: "#FEFCE8" },
  { id: "fruit_color", labelZh: "水果与颜色", iconKey: "apple", badgeEmoji: "🍓", accentBg: "#FFF5EE" },
  { id: "body", labelZh: "身体小五官", iconKey: "nose", badgeEmoji: "🙌", accentBg: "#FDF2F8" },
  { id: "vehicles", labelZh: "交通滴滴", iconKey: "bus", badgeEmoji: "🚗", accentBg: "#EFF6FF" },
  { id: "bedtime", labelZh: "睡前晚安", iconKey: "star", badgeEmoji: "🌙", accentBg: "#F5F3FF" },
];

export const TODDLER_PICTURES: PictureItem[] = [
  // Pack 1: Animals (7)
  { id: "duck", wordId: "duck", packId: "animals", word: "duck", nameZh: "小鸭", iconKey: "duck", cueEn: "Quack, quack! Where is the yellow duck? Tap the duck!", gentleRetryEn: "Listen! Quack, quack! Find the duck!", imitatePromptZh: "学小鸭叫 Quack! Quack!", imitateEn: "Quack, quack!" },
  { id: "cat", wordId: "cat", packId: "animals", word: "cat", nameZh: "小猫", iconKey: "cat", cueEn: "Meow, meow! Can you find the cute cat?", gentleRetryEn: "Meow, meow! Tap the cat!", imitatePromptZh: "学小猫叫 Meow! Meow!", imitateEn: "Meow, meow!" },
  { id: "dog", wordId: "dog", packId: "animals", word: "dog", nameZh: "小狗", iconKey: "dog", cueEn: "Woof, woof! Point to the happy dog!", gentleRetryEn: "Woof, woof! Where is the dog?", imitatePromptZh: "学小狗叫 Woof! Woof!", imitateEn: "Woof, woof!" },
  { id: "frog", wordId: "frog", packId: "animals", word: "frog", nameZh: "青蛙", iconKey: "frog", cueEn: "Ribbit, ribbit! Where is the green frog?", gentleRetryEn: "Ribbit, ribbit! Find the frog!", imitatePromptZh: "学青蛙蹦一下 Ribbit!", imitateEn: "Ribbit, ribbit!" },
  { id: "bear", wordId: "bear", packId: "animals", word: "bear", nameZh: "小熊", iconKey: "bear", cueEn: "Grrr! Look for the big brown bear!", gentleRetryEn: "Grrr! Tap the big bear!", imitatePromptZh: "学大熊走一步 Stomp! Stomp!", imitateEn: "Stomp, stomp!" },
  { id: "rabbit", wordId: "rabbit", packId: "animals", word: "rabbit", nameZh: "兔子", iconKey: "rabbit", cueEn: "Hop, hop! Find the cute rabbit!", gentleRetryEn: "Hop, hop! Where is the rabbit?", imitatePromptZh: "学小兔跳一跳 Hop! Hop!", imitateEn: "Hop, hop!" },
  { id: "pig", wordId: "pig", packId: "animals", word: "pig", nameZh: "小猪", iconKey: "pig", cueEn: "Oink, oink! Tap the pink pig!", gentleRetryEn: "Oink, oink! Find the pig!", imitatePromptZh: "学小猪哼哼 Oink! Oink!", imitateEn: "Oink, oink!" },
  // Pack 2: Fruit & Colors (6)
  { id: "apple", wordId: "apple", packId: "fruit_color", word: "apple", nameZh: "苹果", iconKey: "apple", cueEn: "Yummy! Where is the red apple?", gentleRetryEn: "Crunch, crunch! Find the apple!", imitatePromptZh: "假装咬一口苹果 Crunch!", imitateEn: "Yummy, crunch!" },
  { id: "banana", wordId: "banana", packId: "fruit_color", word: "banana", nameZh: "香蕉", iconKey: "banana", cueEn: "Yummy! Touch the yellow banana!", gentleRetryEn: "Peel, peel! Tap the banana!", imitatePromptZh: "一起剥香蕉 Peel, peel!", imitateEn: "Peel the banana!" },
  { id: "strawberry", wordId: "strawberry", packId: "fruit_color", word: "strawberry", nameZh: "草莓", iconKey: "strawberry", cueEn: "Sweet! Find the red strawberry!", gentleRetryEn: "Sweet and red! Tap strawberry!", imitatePromptZh: "舔舔嘴巴喊 Yummy!", imitateEn: "Yummy strawberry!" },
  { id: "watermelon", wordId: "watermelon", packId: "fruit_color", word: "watermelon", nameZh: "西瓜", iconKey: "watermelon", cueEn: "Juicy! Where is the green watermelon?", gentleRetryEn: "Big and juicy! Tap watermelon!", imitatePromptZh: "拍拍大肚子说 Big!", imitateEn: "Big watermelon!" },
  { id: "red", wordId: "red", packId: "fruit_color", word: "red", nameZh: "红色", iconKey: "color_red", cueEn: "I spy something red! Tap red!", gentleRetryEn: "Look for the color red!", imitatePromptZh: "指指身边红色的东西 Red!", imitateEn: "Red, red!" },
  { id: "yellow", wordId: "yellow", packId: "fruit_color", word: "yellow", nameZh: "黄色", iconKey: "color_yellow", cueEn: "Bright and sunny! Tap yellow!", gentleRetryEn: "Find the color yellow!", imitatePromptZh: "比个太阳圈圈喊 Yellow!", imitateEn: "Yellow, yellow!" },
  // Pack 3: Body Parts (6)
  { id: "nose", wordId: "nose", packId: "body", word: "nose", nameZh: "鼻子", iconKey: "nose", badgeEmoji: "👃", cueEn: "Beep! Touch your nose! Tap nose!", gentleRetryEn: "Wiggle your nose! Find nose!", imitatePromptZh: "轻轻点点小鼻子 Beep!", imitateEn: "Beep my nose!" },
  { id: "hands", wordId: "hands", packId: "body", word: "hands", nameZh: "小手", iconKey: "hands", badgeEmoji: "🙌", cueEn: "Clap your hands! Tap hands!", gentleRetryEn: "Wave your hands! Find hands!", imitatePromptZh: "拍拍小手 Clap! Clap!", imitateEn: "Clap, clap!" },
  { id: "eye", wordId: "eye", packId: "body", word: "eye", nameZh: "眼睛", iconKey: "star", badgeEmoji: "👀", cueEn: "Blink, blink! Where is your eye?", gentleRetryEn: "Open your eyes! Find eye!", imitatePromptZh: "眨眨大眼睛 Blink! Blink!", imitateEn: "Blink, blink!" },
  { id: "ear", wordId: "ear", packId: "body", word: "ear", nameZh: "耳朵", iconKey: "rabbit", badgeEmoji: "👂", cueEn: "Listen! Touch your little ear!", gentleRetryEn: "Cup your ear! Find ear!", imitatePromptZh: "拉拉小耳朵 Listen!", imitateEn: "Listen with my ear!" },
  { id: "mouth", wordId: "mouth", packId: "body", word: "mouth", nameZh: "嘴巴", iconKey: "apple", badgeEmoji: "👄", cueEn: "Big smile! Where is your mouth?", gentleRetryEn: "Show your mouth! Tap mouth!", imitatePromptZh: "嘟嘟小嘴吹一口气 Hoo!", imitateEn: "Big smile!" },
  { id: "foot", wordId: "foot", packId: "body", word: "foot", nameZh: "小脚", iconKey: "run", badgeEmoji: "🦶", cueEn: "Stomp your foot! Tap foot!", gentleRetryEn: "Stomp, stomp! Find foot!", imitatePromptZh: "跺跺小脚丫 Stomp! Stomp!", imitateEn: "Stomp my foot!" },
  // Pack 4: Vehicles & Traffic (6)
  { id: "car", wordId: "car", packId: "vehicles", word: "car", nameZh: "小汽车", iconKey: "car", cueEn: "Vroom, vroom! Find the little car!", gentleRetryEn: "Vroom, vroom! Tap the car!", imitatePromptZh: "双手转方向盘 Vroom!", imitateEn: "Vroom, vroom!" },
  { id: "bus", wordId: "bus", packId: "vehicles", word: "bus", nameZh: "巴士", iconKey: "bus", cueEn: "Beep, beep! Tap the yellow bus!", gentleRetryEn: "Beep, beep! Where is the bus?", imitatePromptZh: "按按大喇叭 Beep! Beep!", imitateEn: "Beep, beep!" },
  { id: "van", wordId: "van", packId: "vehicles", word: "van", nameZh: "货车", iconKey: "van", cueEn: "Zoom! Point to the little van!", gentleRetryEn: "Zoom, zoom! Find the van!", imitatePromptZh: "学小货车开起来 Zoom!", imitateEn: "Zoom, zoom!" },
  { id: "stop", wordId: "stop", packId: "vehicles", word: "stop", nameZh: "停下来", iconKey: "stop", cueEn: "Red light! Tap stop right now!", gentleRetryEn: "Freeze! Find the stop sign!", imitatePromptZh: "变成木头人定住 STOP!", imitateEn: "Freeze! Stop!" },
  { id: "run", wordId: "run", packId: "vehicles", word: "run", nameZh: "快快跑", iconKey: "run", cueEn: "Green light! Ready, set, run!", gentleRetryEn: "Go, go, go! Tap run!", imitatePromptZh: "原地小碎步 Go! Go!", imitateEn: "Run, run, run!" },
  { id: "jump", wordId: "jump", packId: "vehicles", word: "jump", nameZh: "跳一跳", iconKey: "jump", cueEn: "Jump over the puddle! Tap jump!", gentleRetryEn: "Up you go! Find jump!", imitatePromptZh: "开心跳高高 Jump!", imitateEn: "Jump up high!" },
  // Pack 5: Bedtime Goodnight (6)
  { id: "star", wordId: "star", packId: "bedtime", word: "star", nameZh: "星星", iconKey: "star", cueEn: "Twinkle, twinkle! Tap the shiny star!", gentleRetryEn: "Shhh, look up! Find star!", imitatePromptZh: "张合小手一闪一闪 Twinkle!", imitateEn: "Twinkle, twinkle!" },
  { id: "sleep", wordId: "sleep", packId: "bedtime", word: "sleep", nameZh: "睡觉啦", iconKey: "sleep", badgeEmoji: "🌙", cueEn: "Shhh... time to sleep! Tap sleep!", gentleRetryEn: "Close your eyes! Find sleep!", imitatePromptZh: "歪头假装睡着啦 Shhh!", imitateEn: "Shhh, good night!" },
  { id: "bed", wordId: "bed", packId: "bedtime", word: "bed", nameZh: "小床", iconKey: "sleep", badgeEmoji: "🛏️", cueEn: "Cozy and warm! Tap the soft bed!", gentleRetryEn: "Soft pillow! Find the bed!", imitatePromptZh: "摸摸软枕头 Cozy!", imitateEn: "So cozy!" },
  { id: "milk", wordId: "milk", packId: "bedtime", word: "milk", nameZh: "牛奶", iconKey: "milk", cueEn: "Warm bedtime milk! Tap milk!", gentleRetryEn: "Sip warm milk! Find milk!", imitatePromptZh: "咕嘟咕嘟喝口奶 Yummy!", imitateEn: "Warm milk, yummy!" },
  { id: "book", wordId: "book", packId: "bedtime", word: "book", nameZh: "绘本", iconKey: "studio_storybook", badgeEmoji: "📖", cueEn: "Story time! Where is the book?", gentleRetryEn: "Open the pages! Find book!", imitatePromptZh: "做出翻书小动作 Read!", imitateEn: "Read a book!" },
  { id: "happy", wordId: "happy", packId: "bedtime", word: "happy", nameZh: "开心", iconKey: "sun", badgeEmoji: "😊", cueEn: "Sweet smile! Find the happy face!", gentleRetryEn: "Show a smile! Tap happy!", imitatePromptZh: "给爸妈一个甜甜抱抱 Happy!", imitateEn: "I am happy!" },
];

export const RHYTHM_CHANTS: RhythmChant[] = [
  {
    id: "chant_frog", titleZh: "青蛙跳一跳", iconKey: "frog", bg: "#EBF7F0", beats: 4, bpm: 100,
    chantEn: "Green frog, green frog, jump, jump, jump! One, two, three, jump!",
    actionTipZh: "让两根手指扮青蛙，在手心里轻轻跳一跳。",
  },
  {
    id: "chant_duck", titleZh: "小黄鸭游泳", iconKey: "duck", bg: "#FEFCE8", beats: 4, bpm: 104,
    chantEn: "Yellow duck, yellow duck, quack, quack, quack! Swim, swim, swim in the sunny pond!",
    actionTipZh: "挥舞小手臂学小黄鸭划水，一起喊 Quack Quack！",
  },
  {
    id: "chant_clap", titleZh: "拍拍手，挥挥手", iconKey: "clap", bg: "#FFF5EE", beats: 4, bpm: 108,
    chantEn: "Clap your hands! Clap, clap, clap! Wave your hands! Wave, wave, wave! Now STOP!",
    actionTipZh: "拍拍手、挥挥手，听到 STOP 就把小手藏起来。",
  },
  {
    id: "chant_bear", titleZh: "大熊咚咚走", iconKey: "bear", bg: "#FFF8EB", beats: 4, bpm: 84, bedtimeFriendly: true,
    chantEn: "Big brown bear, stomp, stomp, stomp! Sleepy bear, shhh, go to sleep!",
    actionTipZh: "双手轮流轻拍膝盖学大熊走路，听到 sleep 就假装睡觉。",
  },
  {
    id: "chant_bus", titleZh: "小巴士嘀嘀", iconKey: "bus", bg: "#EFF6FF", beats: 4, bpm: 112,
    chantEn: "Yellow bus, beep, beep, beep! Wheels go round and round, all through the town!",
    actionTipZh: "双手在胸前转圈当车轮，大喊 Beep Beep 按喇叭！",
  },
  {
    id: "chant_star", titleZh: "闪闪小星星", iconKey: "star", bg: "#F5F3FF", beats: 4, bpm: 76, bedtimeFriendly: true,
    chantEn: "Twinkle, twinkle, little star! Open and shut your hands! Goodnight, sweet star!",
    actionTipZh: "张开再握紧小手一闪一闪，超适合睡前哄睡！",
  },
];

export function buildListenRound(
  excludeId?: string,
  firstTryStreak = 0,
  packId: ToddlerPackId | "all" = "all",
): ListenRound {
  const basePool =
    packId === "all"
      ? TODDLER_PICTURES
      : TODDLER_PICTURES.filter((p) => p.packId === packId);
  const effectivePool = basePool.length >= 2 ? basePool : TODDLER_PICTURES;
  const candidates = effectivePool.filter((p) => p.id !== excludeId);
  const target = (candidates.length > 0 ? candidates : effectivePool)[
    Math.floor(Math.random() * Math.max(1, candidates.length || effectivePool.length))
  ];
  const pool = effectivePool.filter((p) => p.id !== target.id);
  const choices = [target];
  const usedIcons = new Set([target.iconKey]);
  const desired = Math.min(effectivePool.length, firstTryStreak >= 2 ? 3 : 2);
  while (choices.length < desired && pool.length > 0) {
    const idx = Math.floor(Math.random() * pool.length);
    const [item] = pool.splice(idx, 1);
    if (usedIcons.has(item.iconKey)) continue;
    usedIcons.add(item.iconKey);
    choices.splice(Math.floor(Math.random() * (choices.length + 1)), 0, item);
  }
  return { target, choices };
}
