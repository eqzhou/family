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
  ctaColor: string;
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
      subtitle: "喂小恐龙 1–5 · 分篮子 · 排大小 · 找图形",
      badge: "数感入门",
      artIcon: "dino",
      cardBg: "bg-gradient-to-br from-[#EDF9F2] to-[#FFFDF8]",
      badgeBg: "bg-[#DDF2E5] text-[#225C3E]",
      ctaColor: "bg-[#388660] text-white",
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
      ctaColor: "bg-[#D89216] text-white",
    },
    math_lab: {
      id: "math_lab",
      title: "数感实验室",
      voiceLabel: "数感实验室！快闪识数、青蛙跳数轴、自由分草莓，还有绘本小商店买东西！",
      subtitle: "快闪识数 · 青蛙跳数轴 · 自由分盘 · 小商店",
      badge: "科学数感",
      artIcon: "frog",
      cardBg: "bg-gradient-to-br from-[#EDF9F2] to-[#FFFDF8]",
      badgeBg: "bg-[#DDF2E5] text-[#225C3E]",
      ctaColor: "bg-[#388660] text-white",
    },
    phonics_lab: {
      id: "phonics_lab",
      title: "自然拼读屋",
      voiceLabel: "自然拼读屋！听押韵、26 字母自然音、CVC 词族滑块，还有高频词造句机！",
      subtitle: "押韵听首音 · 26 字母自然音 · CVC 滑块 · 高频词造句",
      badge: "科学拼读",
      artIcon: "kite",
      cardBg: "bg-gradient-to-br from-[#EEF6FD] to-[#FFFDF8]",
      badgeBg: "bg-[#D8E9FA] text-[#1D4E7A]",
      ctaColor: "bg-[#2F72B0] text-white",
    },
    spatial_time: {
      id: "spatial_time",
      title: "空间与时间",
      voiceLabel: "空间与时间工坊！动物排队第几个、魔法镜子对称画、拨小闹钟、百数表！",
      subtitle: "排队第几个 · 镜像对称 · 拨闹钟 · 百数表",
      badge: "几何与时钟",
      artIcon: "studio_clock",
      cardBg: "bg-[#FFF7FA] hover:bg-[#FCEBF2]",
      badgeBg: "bg-[#F8DAE8] text-[#832853]",
      ctaColor: "text-[#A03468]",
    },
    math: {
      id: "math",
      title: isDirector ? "客厅数学卡" : "数学闯关屋",
      voiceLabel: isDirector
        ? "客厅实物数学卡！18 个不重样的家庭小游戏，和爸爸妈妈一起玩！"
        : "数学闯关屋！看图数一数，找一找规律。",
      subtitle: isDirector
        ? "18 张轮换家庭实景卡 · 分类/容量/点数"
        : mathTopics[child.math_stage],
      badge: isDirector ? "18 张实景库" : `数学 ${child.math_stage}`,
      artIcon: "num_10",
      cardBg: "bg-[#FFF8F0] hover:bg-[#FFEFDF]",
      badgeBg: "bg-[#FDE6D4] text-[#9C441F]",
      ctaColor: "text-[#D96B43]",
    },
    forest_theater: {
      id: "forest_theater",
      title: "森林小剧场",
      voiceLabel: "森林童话剧场！八部三幕英语舞台剧，拉开红丝绒大幕，和小动物一起演戏收集道具吧！",
      subtitle: "8 部三幕英语舞台剧 · 角色多声线 · 集道具谢幕",
      badge: "8 部舞台剧",
      artIcon: "bear",
      cardBg: "bg-[#FFF9F0] hover:bg-[#FEF1DC]",
      badgeBg: "bg-[#FDE6D4] text-[#9C441F]",
      ctaColor: "text-[#D96B43]",
    },
    english: {
      id: "english",
      title: isDirector ? "律动英语卡" : "英语听音玩",
      voiceLabel: isDirector
        ? "和大人一起听英语，指一指水果，学小动物，唱歌谣。"
        : blending ? "听英文整句拍图画，还有自然拼读积木，竖起小耳朵来闯关吧！" : "听一听，点一点你听到的那张图。",
      subtitle: isDirector
        ? "18 张轮换日常英语卡 · 起床/餐桌/律动/歌谣"
        : blending ? "听句子找图 · 拼读小单词" : "听英文，找出对应的图片",
      badge: isDirector ? "18 张日常库" : `英语 ${child.english_stage}`,
      artIcon: "cat",
      cardBg: "bg-[#F2F8FE] hover:bg-[#E4F0FC]",
      badgeBg: "bg-[#D8E9FA] text-[#1D4E7A]",
      ctaColor: "text-[#2F72B0]",
    },
    vocab_wall: {
      id: "vocab_wall",
      title: "有声单词墙",
      voiceLabel: "有声单词墙！点任意彩色图画，听好听的英语发音！",
      subtitle: "104 张水彩图卡 · 点读连播与听音找卡",
      badge: "听图认词",
      artIcon: "apple",
      cardBg: "bg-[#FFFBF0] hover:bg-[#FEF3D5]",
      badgeBg: "bg-[#FCE8B2] text-[#7D520A]",
      ctaColor: "text-[#9A630D]",
    },
    storybook: {
      id: "storybook",
      title: "短篇绘本屋",
      voiceLabel: "短篇绘本屋！说说你想听的故事，一起把它画成一本书吧！",
      subtitle: "一句话创作水彩绘本 · 中英双语伴读",
      badge: "有声绘本",
      artIcon: "studio_storybook",
      cardBg: "bg-[#FDF6FB] hover:bg-[#F9EBF5]",
      badgeBg: "bg-[#F6DCEF] text-[#7B2E62]",
      ctaColor: "text-[#8A346F]",
    },
    bedtime_nest: {
      id: "bedtime_nest",
      title: "故事窝·晚安伴睡",
      voiceLabel: "故事窝晚安伴睡台！调暗灯光，听软绵绵的睡前连载故事，伴着轻柔八音盒安稳入睡吧！",
      subtitle: "5 套晚安连载 · 暗色护眼熄屏 · 定时轻音乐伴读",
      badge: "睡前哄睡",
      artIcon: "star",
      cardBg: "bg-gradient-to-br from-[#EFEAF9] to-[#FFFDF8]",
      badgeBg: "bg-[#E2DAF7] text-[#3F2E72]",
      ctaColor: "text-[#4C368A]",
    },
    drawing_book: {
      id: "drawing_book",
      title: "神笔涂色板",
      voiceLabel: "神笔涂色板！用小手指涂涂画画，把你的画变成水彩魔法画！",
      subtitle: "手指画画涂色 · 原画秒变水彩作品",
      badge: "魔法画笔",
      artIcon: "studio_palette",
      cardBg: "bg-[#F7F4FE] hover:bg-[#EDE6FD]",
      badgeBg: "bg-[#E5DCFA] text-[#4C328A]",
      ctaColor: "text-[#583CA0]",
    },
    family_moments: {
      id: "family_moments",
      title: "家庭时光",
      voiceLabel: "家庭时光陪伴卡！和爸爸妈妈一起共读、散步、收玩具，打卡收获温暖小星星！",
      subtitle: "全家陪伴微习惯打卡 · 7 天阳光足迹连星星罐",
      badge: "亲子打卡",
      artIcon: "rabbit",
      cardBg: "bg-gradient-to-br from-[#FFF9EB] to-[#F3FBF6] hover:bg-[#F7F6E8]",
      badgeBg: "bg-[#DDF2E5] text-[#225C3E]",
      ctaColor: "text-[#225C3E]",
    },
    growth_album: {
      id: "growth_album",
      title: "小脚印成长册",
      voiceLabel: "小脚印成长相册！翻开看看你的水彩画、故事书和每一次长高突破的闪光脚印吧！",
      subtitle: "自动汇总画作绘本勋章 · 记录成长里程碑与身高体重",
      badge: "成长时间轴",
      artIcon: "trophy_crown",
      cardBg: "bg-gradient-to-br from-[#FFF7F0] to-[#FFFDF8] hover:bg-[#FEEFE2]",
      badgeBg: "bg-[#FDE6D4] text-[#9C441F]",
      ctaColor: "text-[#B74D29]",
    },
    weekend_outing: {
      id: "weekend_outing",
      title: "周末亲子",
      voiceLabel: "周末亲子出游副驾驶！规划晴天和雨天两套行程，打印寻宝卡，把快乐留进成长册和晚安故事！",
      subtitle: "晴雨双方案 · 寻宝 BINGO 打印 · 打包与复盘",
      badge: "零屏出游",
      artIcon: "kite",
      cardBg: "bg-gradient-to-br from-[#EDF9F2] to-[#FEF9EC] hover:bg-[#E5F4EC]",
      badgeBg: "bg-[#DDF2E5] text-[#225C3E]",
      ctaColor: "text-[#225C3E]",
    },
  };
}
