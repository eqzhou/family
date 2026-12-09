export interface ProtagonistTemplate {
  id: string;
  label: string;
  icon: string;
}

export interface SettingTemplate {
  id: string;
  label: string;
}

export const STORYBOOK_PROTAGONISTS: readonly ProtagonistTemplate[] = [
  { id: "two fluffy yellow ducklings", label: "两只小黄鸭", icon: "duck" },
  { id: "a cute pink-eared rabbit", label: "粉耳朵小兔", icon: "rabbit" },
  { id: "a friendly baby green dinosaur", label: "好奇小恐龙", icon: "dino" },
  { id: "a cozy brown bear cub", label: "红围巾小熊", icon: "bear" },
  { id: "a cheerful orange kitten", label: "爱笑小橘猫", icon: "cat" },
  { id: "a brave little puppy", label: "勇敢小狗狗", icon: "dog" },
];

export const STORYBOOK_SETTINGS: readonly SettingTemplate[] = [
  { id: "by a sunny lotus pond", label: "阳光荷花池" },
  { id: "in a magical rainbow forest", label: "彩虹蘑菇森林" },
  { id: "on a soft marshmallow cloud island", label: "软绵绵云朵岛" },
  { id: "in a cozy woodland treehouse", label: "森林小树屋" },
];

export const STORYBOOK_THEMES: readonly string[] = [
  "快乐分享好东西",
  "勇敢尝试第一次",
  "晚安月亮哄睡故事",
  "姐弟手拉手大冒险",
  "认识颜色与数数寻宝",
];

export const ONE_SENTENCE_INSPIRATIONS: readonly string[] = [
  "一只怕黑的小刺猬，坐着热气球给月亮送去一颗草莓蛋糕",
  "戴宇航员头盔的小橘猫，在彩虹星球帮小星星找回走丢的云朵",
  "爱喝牛奶的绿色小恐龙，今天第一次自己穿好红雨靴去踩水坑",
  "背着热可可书包的小企鹅，划着纸船穿过森林给小熊过生日",
  "下雨天的小蜗牛撑着荷叶伞，一路邀请蚂蚁和瓢虫回家喝热汤",
  "姐姐和弟弟坐着会飞的大枕头，去云朵游乐园和星星捉迷藏",
  "两只小海豚在发光的海底音乐盒里，帮迷路的小海星找到了家",
  "一只会画画的小狐狸，用七彩画笔把安静的冬天变成了春天",
];
