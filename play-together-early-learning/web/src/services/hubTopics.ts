import type { StudioChoice } from "../data/studioCatalog";
import type { ChildProfile } from "../types/api";

export const TOPICS = [
  { id: "math", label: "数学", art: "num_3" },
  { id: "english", label: "英语", art: "lion" },
  { id: "stories", label: "读和画", art: "studio_storybook" },
  { id: "family", label: "全家玩", art: "rabbit" },
] as const;

export type Topic = typeof TOPICS[number]["id"];
export type TopicFilter = Topic | "all";

export const studioTopic: Record<StudioChoice, Topic> = {
  math: "math", math_lab: "math", spatial_time: "math", toddler_play: "math",
  english: "english", toddler_english: "english", phonics_lab: "english",
  forest_theater: "english", vocab_wall: "english",
  storybook: "stories", bedtime_nest: "stories", drawing_book: "stories",
  family_moments: "family", growth_album: "family", weekend_outing: "family",
};

export interface HubRow {
  heading: string;
  ids: StudioChoice[];
}

type Profile = Pick<ChildProfile, "mode" | "age_years" | "hidden_studios">;

export function hubTopics(child: Profile, requested: TopicFilter, expanded: boolean) {
  const toddler = child.age_years <= 4.5;
  const director = child.mode === "director";
  const limited = toddler && !director;
  const visible = (id: StudioChoice) => !child.hidden_studios?.includes(id);
  const featured: StudioChoice[] = director ? ["math", "english"]
    : toddler ? ["toddler_play", "toddler_english"] : ["math_lab", "phonics_lab"];
  const advanced: HubRow[] = [
    { heading: "分科学习", ids: ["math", "english"] },
    { heading: "空间与英语对话", ids: ["spatial_time", "forest_theater"] },
  ];
  if (limited) advanced.push({ heading: "进阶探索", ids: ["math_lab", "phonics_lab"] });
  const rows: HubRow[] = director ? [{
    heading: "亲子互动工坊",
    ids: toddler ? ["toddler_play", "toddler_english", "forest_theater"]
      : ["math_lab", "phonics_lab", "spatial_time", "forest_theater"],
  }] : advanced;
  const always: HubRow[] = [
    { heading: "绘本共读、故事窝与涂鸦创作", ids: ["storybook", "bedtime_nest", "drawing_book", "vocab_wall"] },
    { heading: "家庭时光陪伴与小脚印成长册", ids: ["family_moments", "growth_album", "weekend_outing"] },
  ];
  const available = [...featured, ...rows.flatMap(row => row.ids), ...always.flatMap(row => row.ids)].filter(visible);
  const topics = TOPICS.filter(topic => available.some(id => studioTopic[id] === topic.id));
  const selected = topics.length > 1 && topics.some(topic => topic.id === requested) ? requested : "all";
  const match = (id: StudioChoice) => visible(id) && (selected === "all" || studioTopic[id] === selected);
  const hasAdvanced = limited && advanced.some(row => row.ids.some(match));
  const sections = limited && !expanded ? always : [...rows, ...always];
  const visibleRows = sections.flatMap(({ heading, ids }) => {
    const cards = ids.filter(match);
    if (!cards.length) return [];
    // A partial group must not advertise activities the parent has hidden.
    return [{ heading: cards.length === ids.length ? heading : "", ids: cards }];
  });
  const groupRows = selected === "all" || !visibleRows.length
    ? visibleRows
    : [{ heading: "", ids: visibleRows.flatMap(row => row.ids) }];
  return { topics, selected, hasAdvanced, featuredIds: featured.filter(match), groupRows, empty: !available.length };
}
