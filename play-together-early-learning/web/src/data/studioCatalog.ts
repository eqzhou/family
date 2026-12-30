import type { ChildProfile } from "../types/api";

export type StudioChoice =
  | "math"
  | "math_lab"
  | "spatial_time"
  | "toddler_play"
  | "toddler_english"
  | "phonics_lab"
  | "forest_theater"
  | "english"
  | "vocab_wall"
  | "storybook"
  | "bedtime_nest"
  | "drawing_book"
  | "growth_album"
  | "family_moments"
  | "weekend_outing";

export interface StudioCardDef {
  id: StudioChoice;
  title: string;
  voiceLabel: string;
  subtitle: string;
  badge: string;
  artIcon: string;
  cardBg: string;
  badgeBg: string;
}

export function buildStudioCatalog(child: ChildProfile): Record<StudioChoice, StudioCardDef> {
  const isDirector = child.mode === "director";
  const mathTopics = {
    M0: "看图数数 · 比多少 · 找规律",
    M1: "分一分 · 合一合 · 10 以内加减",
    M2: "凑十法 · 跳数轴 · 逛商店",
    M3: "分水果 · 解生活小难题",
  };
  const blending = child.english_stage === "E2" || child.english_stage === "E3";

  return {
    toddler_play: {
      id: "toddler_play",
      title: "宝宝数学角",
      voiceLabel: "宝宝数学角！喂小恐龙吃草莓、分篮子、排大小、帮图形宝宝找回家！",
      subtitle: "数数草莓，喂给小恐龙",
      badge: "数感入门",
      artIcon: "dino",
      cardBg: "bg-gradient-to-br from-[#EDF9F2] to-[#FFFDF8]",
      badgeBg: "bg-[#DDF2E5] text-[#225C3E]",
    },
    toddler_english: {
      id: "toddler_english",
      title: "宝宝磨耳朵",
      voiceLabel: "听听英语，找找图片，还能一起拍手唱歌！",
      subtitle: "听音找图 · 6 首拍手歌谣",
      badge: "听音入门",
      artIcon: "lion",
      cardBg: "bg-gradient-to-br from-[#FFF9EA] to-[#FFFDF8]",
      badgeBg: "bg-[#FCE8B2] text-[#7D520A]",
    },
    math_lab: {
      id: "math_lab",
      title: "数感实验室",
      voiceLabel: "数感实验室！快闪识数、青蛙跳数轴、自由分草莓，还有绘本小商店买东西！",
      subtitle: "看点数，帮青蛙跳格子",
      badge: "数一数",
      artIcon: "frog",
      cardBg: "bg-gradient-to-br from-[#EDF9F2] to-[#FFFDF8]",
      badgeBg: "bg-[#DDF2E5] text-[#225C3E]",
    },
    phonics_lab: {
      id: "phonics_lab",
      title: "自然拼读屋",
      voiceLabel: "听听字母的声音，把它们拼成一个小单词吧！",
      subtitle: "听字母，拼出小单词",
      badge: "拼一拼",
      artIcon: "kite",
      cardBg: "bg-gradient-to-br from-[#EEF6FD] to-[#FFFDF8]",
      badgeBg: "bg-[#D8E9FA] text-[#1D4E7A]",
    },
    spatial_time: {
      id: "spatial_time",
      title: "空间与时间",
      voiceLabel: "空间与时间工坊！动物排队第几个、魔法镜子对称画、拨小闹钟、百数表！",
      subtitle: "排排队，拨拨小闹钟",
      badge: "几何与时钟",
      artIcon: "studio_clock",
      cardBg: "bg-[#FFF7FA] hover:bg-[#FCEBF2]",
      badgeBg: "bg-[#F8DAE8] text-[#832853]",
    },
    math: {
      id: "math",
      title: isDirector ? "客厅数学卡" : "数学闯关屋",
      voiceLabel: isDirector
        ? "客厅实物数学卡！18 个不重样的家庭小游戏，和爸爸妈妈一起玩！"
        : "数学闯关屋！看图数一数，找一找规律。",
      subtitle: isDirector
        ? "和大人一起分一分、数一数"
        : mathTopics[child.math_stage],
      badge: isDirector ? "亲子数学" : "数学游戏",
      artIcon: "num_10",
      cardBg: "bg-[#FFF8F0] hover:bg-[#FFEFDF]",
      badgeBg: "bg-[#FDE6D4] text-[#9C441F]",
    },
    forest_theater: {
      id: "forest_theater",
      title: "森林小剧场",
      voiceLabel: "森林童话剧场！八部三幕英语舞台剧，拉开红丝绒大幕，和小动物一起演戏收集道具吧！",
      subtitle: "和小动物一起演英语故事",
      badge: "8 部舞台剧",
      artIcon: "bear",
      cardBg: "bg-[#FFF9F0] hover:bg-[#FEF1DC]",
      badgeBg: "bg-[#FDE6D4] text-[#9C441F]",
    },
    english: {
      id: "english",
      title: isDirector ? "律动英语卡" : "英语听音玩",
      voiceLabel: isDirector
        ? "和大人一起听英语，指一指水果，学小动物，唱歌谣。"
        : blending ? "听英文整句拍图画，还有自然拼读积木，竖起小耳朵来闯关吧！" : "听一听，点一点你听到的那张图。",
      subtitle: isDirector
        ? "和大人一起听英语、做动作"
        : blending ? "听句子找图 · 拼读小单词" : "听英语，点图片",
      badge: isDirector ? "亲子英语" : "听一听",
      artIcon: "cat",
      cardBg: "bg-[#F2F8FE] hover:bg-[#E4F0FC]",
      badgeBg: "bg-[#D8E9FA] text-[#1D4E7A]",
    },
    vocab_wall: {
      id: "vocab_wall",
      title: "有声单词墙",
      voiceLabel: "有声单词墙！点任意彩色图画，听好听的英语发音！",
      subtitle: "点读 104 张水彩图卡",
      badge: "听图认词",
      artIcon: "apple",
      cardBg: "bg-[#FFFBF0] hover:bg-[#FEF3D5]",
      badgeBg: "bg-[#FCE8B2] text-[#7D520A]",
    },
    storybook: {
      id: "storybook",
      title: "短篇绘本屋",
      voiceLabel: "短篇绘本屋！说说你想听的故事，一起把它画成一本书吧！",
      subtitle: "说个点子，画一本书",
      badge: "有声绘本",
      artIcon: "studio_storybook",
      cardBg: "bg-[#FDF6FB] hover:bg-[#F9EBF5]",
      badgeBg: "bg-[#F6DCEF] text-[#7B2E62]",
    },
    bedtime_nest: {
      id: "bedtime_nest",
      title: "故事窝·晚安伴睡",
      voiceLabel: "闭上眼睛，听一个轻轻的晚安故事吧。",
      subtitle: "闭上眼睛，听晚安故事",
      badge: "睡前哄睡",
      artIcon: "star",
      cardBg: "bg-gradient-to-br from-[#EFEAF9] to-[#FFFDF8]",
      badgeBg: "bg-[#E2DAF7] text-[#3F2E72]",
    },
    drawing_book: {
      id: "drawing_book",
      title: "神笔涂色板",
      voiceLabel: "神笔涂色板！用小手指涂涂画画，把你的画变成水彩魔法画！",
      subtitle: "用手指画画，涂上颜色",
      badge: "魔法画笔",
      artIcon: "studio_palette",
      cardBg: "bg-[#F7F4FE] hover:bg-[#EDE6FD]",
      badgeBg: "bg-[#E5DCFA] text-[#4C328A]",
    },
    family_moments: {
      id: "family_moments",
      title: "家庭时光",
      voiceLabel: "家庭时光陪伴卡！和爸爸妈妈一起共读、散步、收玩具，打卡收获温暖小星星！",
      subtitle: "散步、共读，一起打卡",
      badge: "亲子打卡",
      artIcon: "rabbit",
      cardBg: "bg-gradient-to-br from-[#FFF9EB] to-[#F3FBF6] hover:bg-[#F7F6E8]",
      badgeBg: "bg-[#DDF2E5] text-[#225C3E]",
    },
    growth_album: {
      id: "growth_album",
      title: "小脚印成长册",
      voiceLabel: "小脚印成长相册！翻开看看你的水彩画、故事书和每一次长高突破的闪光脚印吧！",
      subtitle: "翻翻画作，看看自己长多高",
      badge: "成长时间轴",
      artIcon: "trophy_crown",
      cardBg: "bg-gradient-to-br from-[#FFF7F0] to-[#FFFDF8] hover:bg-[#FEEFE2]",
      badgeBg: "bg-[#FDE6D4] text-[#9C441F]",
    },
    weekend_outing: {
      id: "weekend_outing",
      title: "周末亲子",
      voiceLabel: "周末去哪里玩？和家人选个地方，带上寻宝卡出发吧！",
      subtitle: "选个地方，出发去寻宝",
      badge: "零屏出游",
      artIcon: "kite",
      cardBg: "bg-gradient-to-br from-[#EDF9F2] to-[#FEF9EC] hover:bg-[#E5F4EC]",
      badgeBg: "bg-[#DDF2E5] text-[#225C3E]",
    },
  };
}
