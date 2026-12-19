"""Pure domain catalog and unlock rules for achievement badges, sticker boards & star jar skins."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

BadgeCategory = Literal["stars", "streak", "math", "english", "creative", "family"]
StickerSceneId = Literal["forest", "ocean", "sky"]
StarJarSkinId = Literal["honey", "galaxy", "rainbow", "moon"]

ALLOWED_SCENES: frozenset[str] = frozenset({"forest", "ocean", "sky"})
ALLOWED_JAR_SKINS: frozenset[str] = frozenset({"honey", "galaxy", "rainbow", "moon"})


class AchievementMetrics(BaseModel):
    """Real persisted learning & companionship signals aggregated for one child."""

    total_earned: int = 0
    active_days_max_streak: int = 0
    daily_slam_count: int = 0
    mastered_math_count: int = 0
    spatial_practiced_count: int = 0
    printable_completed_count: int = 0
    mastered_english_words: int = 0
    theater_plays: int = 0
    artwork_count: int = 0
    book_count: int = 0
    bedtime_count: int = 0
    habit_checkins_total: int = 0
    habit_streak_max: int = 0
    milestone_count: int = 0
    coplay_rounds: int = 0


class BadgeDefinition(BaseModel):
    """Static definition of an illustrated achievement sticker."""

    id: str
    title_zh: str
    desc_zh: str
    category: BadgeCategory
    icon_key: str
    accent_hex: str
    metric: str
    target: int = Field(ge=1)


class BadgeStatus(BaseModel):
    """Child-specific unlock state and progress for one achievement sticker."""

    id: str
    title_zh: str
    desc_zh: str
    category: BadgeCategory
    icon_key: str
    accent_hex: str
    unlocked: bool
    unlocked_at: str | None = None
    progress: int
    target: int


class JarSkinDefinition(BaseModel):
    """Static definition of a visual Star Jar skin."""

    id: StarJarSkinId
    title_zh: str
    desc_zh: str
    unlock_hint_zh: str
    accent_hex: str


class JarSkinStatus(JarSkinDefinition):
    """Child-specific unlock status for one Star Jar skin."""

    unlocked: bool
    progress: int
    target: int


class StickerPlacement(BaseModel):
    """One unlocked achievement sticker placed on a decorative scene board."""

    id: str = Field(min_length=1, max_length=48)
    badge_id: str = Field(min_length=1, max_length=48)
    scene: StickerSceneId
    x_pct: float = Field(ge=4.0, le=96.0)
    y_pct: float = Field(ge=6.0, le=94.0)
    scale: float = Field(default=1.0, ge=0.7, le=1.6)
    rotation: float = Field(default=0.0, ge=-25.0, le=25.0)


class SaveStickerBoardReq(BaseModel):
    """Client payload to persist a child's scene layout and selected star jar skin."""

    active_scene: StickerSceneId = "forest"
    active_jar_skin: StarJarSkinId = "honey"
    placements: list[StickerPlacement] = Field(default_factory=list, max_length=60)


class StickerAlbumDTO(BaseModel):
    """Complete sticker album & star jar skin snapshot for one child."""

    child_id: str
    badges: list[BadgeStatus]
    jar_skins: list[JarSkinStatus]
    unlocked_badge_count: int
    total_badge_count: int
    newly_unlocked_badge_ids: list[str] = Field(default_factory=list)
    active_scene: StickerSceneId = "forest"
    active_jar_skin: StarJarSkinId = "honey"
    placements: list[StickerPlacement] = Field(default_factory=list)
    updated_at: str = ""


class LockedAssetError(PermissionError):
    """Raised when saving a sticker board references a locked badge or jar skin."""


BADGE_CATALOG: tuple[BadgeDefinition, ...] = (
    # Stars (4)
    BadgeDefinition(
        id="first_star", title_zh="初绽星光", desc_zh="收获第 1 颗小星星",
        category="stars", icon_key="star", accent_hex="#D89216", metric="total_earned", target=1,
    ),
    BadgeDefinition(
        id="stars_20", title_zh="闪亮星袋", desc_zh="累计收获 20 颗星星",
        category="stars", icon_key="star_blue", accent_hex="#2F72B0", metric="total_earned", target=20,
    ),
    BadgeDefinition(
        id="stars_50", title_zh="星光达人", desc_zh="累计收获 50 颗星星",
        category="stars", icon_key="trophy_crown", accent_hex="#C67D0A", metric="total_earned", target=50,
    ),
    BadgeDefinition(
        id="stars_100", title_zh="百星小队长", desc_zh="累计收获 100 颗星星",
        category="stars", icon_key="sun", accent_hex="#D96B43", metric="total_earned", target=100,
    ),
    # Streak (4)
    BadgeDefinition(
        id="active_3d", title_zh="三天爱探索", desc_zh="连续 3 天点亮探索足迹",
        category="streak", icon_key="rabbit", accent_hex="#388660", metric="active_days_max_streak", target=3,
    ),
    BadgeDefinition(
        id="active_7d", title_zh="一周小冠军", desc_zh="连续 7 天保持好奇心",
        category="streak", icon_key="lion", accent_hex="#D89216", metric="active_days_max_streak", target=7,
    ),
    BadgeDefinition(
        id="active_14d", title_zh="两周小坚持", desc_zh="连续 14 天温暖陪伴",
        category="streak", icon_key="dino", accent_hex="#225C3E", metric="active_days_max_streak", target=14,
    ),
    BadgeDefinition(
        id="daily_slam_1", title_zh="三步满贯", desc_zh="首次完成今日 3 步探险",
        category="streak", icon_key="kite", accent_hex="#2F72B0", metric="daily_slam_count", target=1,
    ),
    # Math & Spatial (5)
    BadgeDefinition(
        id="math_first", title_zh="数感萌新", desc_zh="点亮第 1 项数学技能",
        category="math", icon_key="num_1", accent_hex="#388660", metric="mastered_math_count", target=1,
    ),
    BadgeDefinition(
        id="math_5", title_zh="数字好朋友", desc_zh="掌握 5 项数学小本领",
        category="math", icon_key="num_5", accent_hex="#2E7D60", metric="mastered_math_count", target=5,
    ),
    BadgeDefinition(
        id="math_10", title_zh="算理小博士", desc_zh="掌握 10 项数学小本领",
        category="math", icon_key="num_10", accent_hex="#D96B43", metric="mastered_math_count", target=10,
    ),
    BadgeDefinition(
        id="spatial_explorer", title_zh="空间小能手", desc_zh="体验空间与时钟工坊",
        category="math", icon_key="studio_clock", accent_hex="#A03468", metric="spatial_practiced_count", target=1,
    ),
    BadgeDefinition(
        id="printable_1", title_zh="纸面小打卡", desc_zh="完成 1 张纸面练习纸",
        category="math", icon_key="frog", accent_hex="#327451", metric="printable_completed_count", target=1,
    ),
    # English & Theater (5)
    BadgeDefinition(
        id="vocab_5", title_zh="听音萌芽", desc_zh="熟悉 5 个英语小单词",
        category="english", icon_key="apple", accent_hex="#D96B43", metric="mastered_english_words", target=5,
    ),
    BadgeDefinition(
        id="vocab_15", title_zh="单词小达人", desc_zh="熟悉 15 个英语小单词",
        category="english", icon_key="banana", accent_hex="#D89216", metric="mastered_english_words", target=15,
    ),
    BadgeDefinition(
        id="vocab_30", title_zh="双语小百科", desc_zh="熟悉 30 个英语小单词",
        category="english", icon_key="watermelon", accent_hex="#388660", metric="mastered_english_words", target=30,
    ),
    BadgeDefinition(
        id="theater_1", title_zh="剧场首登台", desc_zh="完成 1 部森林小剧场",
        category="english", icon_key="bear", accent_hex="#B74D29", metric="theater_plays", target=1,
    ),
    BadgeDefinition(
        id="theater_3", title_zh="童话大主演", desc_zh="累计演出 3 场森林剧场",
        category="english", icon_key="queen", accent_hex="#8A346F", metric="theater_plays", target=3,
    ),
    # Creative & Reading (4)
    BadgeDefinition(
        id="art_1", title_zh="小小画笔", desc_zh="保存第 1 幅绘画作品",
        category="creative", icon_key="studio_palette", accent_hex="#583CA0", metric="artwork_count", target=1,
    ),
    BadgeDefinition(
        id="art_5", title_zh="水彩小画家", desc_zh="累计创作 5 幅绘画作品",
        category="creative", icon_key="duck", accent_hex="#D89216", metric="artwork_count", target=5,
    ),
    BadgeDefinition(
        id="book_1", title_zh="第一本绘本", desc_zh="创作或共读 1 本小绘本",
        category="creative", icon_key="studio_storybook", accent_hex="#8A346F", metric="book_count", target=1,
    ),
    BadgeDefinition(
        id="book_5", title_zh="绘本小书虫", desc_zh="累计拥有 5 本绘本故事",
        category="creative", icon_key="bird", accent_hex="#2F72B0", metric="book_count", target=5,
    ),
    # Family & Co-Play (4)
    BadgeDefinition(
        id="habit_1", title_zh="温暖小习惯", desc_zh="完成第 1 次家庭时光打卡",
        category="family", icon_key="strawberry", accent_hex="#D96B43", metric="habit_checkins_total", target=1,
    ),
    BadgeDefinition(
        id="habit_streak_7", title_zh="陪伴之星", desc_zh="家庭时光连续打卡 7 天",
        category="family", icon_key="cat", accent_hex="#B74D29", metric="habit_streak_max", target=7,
    ),
    BadgeDefinition(
        id="milestone_1", title_zh="闪光小脚印", desc_zh="记录第 1 条成长里程碑",
        category="family", icon_key="egg", accent_hex="#388660", metric="milestone_count", target=1,
    ),
    BadgeDefinition(
        id="coplay_1", title_zh="姐弟好搭档", desc_zh="完成 1 轮双人共玩挑战",
        category="family", icon_key="dog", accent_hex="#2F72B0", metric="coplay_rounds", target=1,
    ),
)

BADGE_BY_ID: dict[str, BadgeDefinition] = {b.id: b for b in BADGE_CATALOG}

JAR_SKIN_CATALOG: tuple[JarSkinDefinition, ...] = (
    JarSkinDefinition(
        id="honey", title_zh="森林蜜罐", desc_zh="暖金蜂蜜波纹与木塞瓶盖",
        unlock_hint_zh="默认拥有", accent_hex="#D89216",
    ),
    JarSkinDefinition(
        id="galaxy", title_zh="银河星瓶", desc_zh="深蓝星云与闪烁星屑",
        unlock_hint_zh="累计 20⭐ 或解锁 5 枚贴纸", accent_hex="#4F46E5",
    ),
    JarSkinDefinition(
        id="rainbow", title_zh="彩虹云罐", desc_zh="柔和彩虹分层与云朵瓶盖",
        unlock_hint_zh="解锁 8 枚贴纸或掌握 10 项技能/词汇", accent_hex="#EC4899",
    ),
    JarSkinDefinition(
        id="moon", title_zh="月亮灯笼", desc_zh="温柔弯月夜光灯笼罐",
        unlock_hint_zh="听 1 个晚安故事或连续陪伴 3 天", accent_hex="#6D58B3",
    ),
)


def compute_max_consecutive_days(iso_dates: set[str]) -> int:
    """Compute the longest consecutive run of valid ISO calendar dates."""
    from datetime import date

    parsed: list[date] = []
    for raw in iso_dates:
        try:
            parsed.append(date.fromisoformat(raw[:10]))
        except ValueError:
            continue
    if not parsed:
        return 0
    ordered = sorted(set(parsed))
    best = 1
    current = 1
    for idx in range(1, len(ordered)):
        if (ordered[idx] - ordered[idx - 1]).days == 1:
            current += 1
            best = max(best, current)
        else:
            current = 1
    return best


def evaluate_badges(
    metrics: AchievementMetrics, existing_unlocks: dict[str, str]
) -> tuple[list[BadgeStatus], list[str]]:
    """Evaluate all 26 badges against live metrics, preserving previously earned unlocks."""
    statuses: list[BadgeStatus] = []
    newly_unlocked: list[str] = []
    for badge in BADGE_CATALOG:
        raw_value = int(getattr(metrics, badge.metric, 0))
        progress = min(badge.target, max(0, raw_value))
        was_unlocked = badge.id in existing_unlocks
        is_unlocked = was_unlocked or raw_value >= badge.target
        if is_unlocked and not was_unlocked:
            newly_unlocked.append(badge.id)
        statuses.append(
            BadgeStatus(
                id=badge.id,
                title_zh=badge.title_zh,
                desc_zh=badge.desc_zh,
                category=badge.category,
                icon_key=badge.icon_key,
                accent_hex=badge.accent_hex,
                unlocked=is_unlocked,
                unlocked_at=existing_unlocks.get(badge.id),
                progress=badge.target if is_unlocked else progress,
                target=badge.target,
            )
        )
    return statuses, newly_unlocked


def evaluate_jar_skins(
    metrics: AchievementMetrics, unlocked_badge_count: int
) -> list[JarSkinStatus]:
    """Evaluate unlock conditions for the 4 star jar skins."""
    skills_and_words = metrics.mastered_math_count + metrics.mastered_english_words
    result: list[JarSkinStatus] = []
    for skin in JAR_SKIN_CATALOG:
        if skin.id == "honey":
            unlocked, prog, target = True, 1, 1
        elif skin.id == "galaxy":
            unlocked = metrics.total_earned >= 20 or unlocked_badge_count >= 5
            prog, target = min(20, max(metrics.total_earned, unlocked_badge_count * 4)), 20
        elif skin.id == "rainbow":
            unlocked = unlocked_badge_count >= 8 or skills_and_words >= 10
            prog, target = min(8, max(unlocked_badge_count, int(skills_and_words * 0.8))), 8
        else:
            unlocked = (
                metrics.bedtime_count >= 1
                or metrics.habit_streak_max >= 3
                or unlocked_badge_count >= 12
            )
            prog = min(3, max(metrics.bedtime_count * 3, metrics.habit_streak_max))
            target = 3
        result.append(
            JarSkinStatus(
                id=skin.id,
                title_zh=skin.title_zh,
                desc_zh=skin.desc_zh,
                unlock_hint_zh=skin.unlock_hint_zh,
                accent_hex=skin.accent_hex,
                unlocked=unlocked,
                progress=target if unlocked else prog,
                target=target,
            )
        )
    return result
