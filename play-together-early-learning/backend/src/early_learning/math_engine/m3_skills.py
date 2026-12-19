"""Stage M3 math builders: 6 varied word-problem, reversal, fair-share, and substitution skills."""

from __future__ import annotations

import random

from early_learning.curriculum.catalog import MATH_SKILL_TITLES_ZH
from early_learning.math_engine.m0_m1 import spoilers_for_int
from early_learning.math_engine.models import MathProblem, MathVisualSpec

_ONE_STEP_ADD_SCENES: tuple[tuple[str, str, str, str, str, str], ...] = (
    ("rabbit", "bear", "故事巴士上坐着 {a} 只小动物，到森林站又上来了 {b} 只，现在车上一共有几只？", "又上来了", "车上一共有", "只"),
    ("apple", "strawberry", "果园篮子里有 {a} 个红苹果，妈妈又摘了 {b} 个放进来，篮子里现在一共有几个？", "又摘了", "篮子里一共有", "个"),
    ("star", "star_blue", "贴纸本里已经贴了 {a} 颗小星星，今天又新得了 {b} 颗，现在一共有几颗星星？", "又新得了", "一共有", "颗"),
    ("duck", "frog", "小池塘里有 {a} 只小黄鸭在游水，又游来了 {b} 只小青蛙，池塘里现在一共有几只？", "又游来了", "一共有", "只"),
)

_ONE_STEP_SUB_SCENES: tuple[tuple[str, str, str, str, str, str], ...] = (
    ("rabbit", "bear", "故事巴士上原来有 {a} 只小动物，到站后下去了 {b} 只，车上还剩下几只小动物？", "下去了", "车上还剩下", "只"),
    ("apple", "strawberry", "盘子里原来有 {a} 个红苹果，大家分着吃掉了 {b} 个，盘子里还剩下几个？", "吃掉了", "还剩下", "个"),
    ("duck", "frog", "荷塘里原来有 {a} 只小黄鸭，有 {b} 只摇摇摆摆上岸回家啦，水里还剩几只？", "上岸回家", "水里还剩", "只"),
    ("cup", "box", "绘本架上原来借出了 {a} 本故事书，刚刚归还放回了 {b} 本，还需要还几本呢？", "放回了", "还需要还", "本"),
)

_SUBSTITUTE_PAIRS: tuple[tuple[str, str, str, str], ...] = (
    ("apple", "苹果", "strawberry", "颗草莓"),
    ("bear", "小熊砝码", "apple", "个苹果"),
    ("duck", "小黄鸭", "star", "颗星星"),
    ("dino", "小恐龙", "egg", "个恐龙蛋"),
)


def build_m3_problem(
    skill_id: str,
    pid: str,
    rng: random.Random,
    icon_key: str,
    unit_zh: str,
    difficulty: int = 1,
) -> MathProblem | None:
    """Build deterministic problems for the 6 Stage M3 skills."""
    if skill_id == "reverse_story":
        is_add_reverse = rng.choice([True, False]) if difficulty >= 2 or rng.random() < 0.4 else False
        if is_add_reverse:
            added = rng.randint(2, 5) if difficulty <= 1 else rng.randint(3, 6)
            original = rng.randint(2, 5) if difficulty <= 1 else rng.randint(4, 9)
            now_total = original + added
            return MathProblem(
                problem_id=pid,
                stage="M3",
                skill_id="reverse_story",
                skill_title_zh=MATH_SKILL_TITLES_ZH["reverse_story"],
                prompt_zh=(
                    f"逆向小侦探：刚刚又新添了 {added} {unit_zh}，现在盒子里一共有 {now_total} 个，"
                    "想一想，在没添之前【原来】有几个？"
                ),
                equation_display=f"? + {added} = {now_total}",
                expected_answer=str(original),
                forbidden_spoiler_tokens=spoilers_for_int(original),
                socratic_hints=[
                    "想一想：还没添之前，盒子里应该比现在更多还是更少呢？",
                    f"把后来新添的 {added} 个拿走看看，总数 {now_total} 还剩几个？",
                    f"{now_total} 减去 {added}，原来一共有 {original} 个！",
                ],
                visual_spec=MathVisualSpec(
                    kind="number_bond",
                    icon_key=icon_key,
                    whole=now_total,
                    part_a=added,
                    part_b=original,
                    missing_slot="part_b",
                ),
            )

        eaten = rng.randint(2, 5) if difficulty <= 1 else rng.randint(3, 7)
        remain = rng.randint(3, 6) if difficulty <= 1 else rng.randint(4, 9)
        original = eaten + remain
        edible = icon_key in {"strawberry", "apple"}
        action_verb = "吃掉了" if edible else "送走了"
        container = "盘子里" if edible else "盒子里"
        before_phrase = "没吃之前" if edible else "没送走之前"
        return MathProblem(
            problem_id=pid,
            stage="M3",
            skill_id="reverse_story",
            skill_title_zh=MATH_SKILL_TITLES_ZH["reverse_story"],
            prompt_zh=(
                f"逆向小侦探：刚刚{action_verb} {eaten} {unit_zh}，{container}还剩下 {remain} 个，"
                f"想一想，{before_phrase}{container}【原来】一共有几个？"
            ),
            equation_display=f"? - {eaten} = {remain}",
            expected_answer=str(original),
            forbidden_spoiler_tokens=spoilers_for_int(original),
            socratic_hints=[
                f"别被‘{action_verb}’骗住啦！{before_phrase}数量肯定比剩下的更多，要把{action_verb[:-1]}的和剩下的合起来看！",
                f"看着十格阵，把{action_verb[:-1]}的 {eaten} 个和剩下的 {remain} 个合在一起数数看！",
                f"{action_verb[:-1]}的 {eaten} 个加剩下的 {remain} 个，原来一共有 {original} 个！",
            ],
            visual_spec=MathVisualSpec(
                kind="ten_frame",
                icon_key=icon_key,
                secondary_icon_key="star_blue",
                frame_cells=20 if original > 10 else 10,
                primary_count=remain,
                secondary_count=eaten,
            ),
        )

    if skill_id == "fair_share":
        each = rng.randint(2, 5) if difficulty <= 1 else rng.randint(4, 8)
        total = each * 2
        return MathProblem(
            problem_id=pid,
            stage="M3",
            skill_id="fair_share",
            skill_title_zh=MATH_SKILL_TITLES_ZH["fair_share"],
            prompt_zh=(
                f"公平分一分：一共有 {total} {unit_zh}，要公平分给姐姐和弟弟 2 个人，"
                "每个人正好分到几个呀？"
            ),
            equation_display=f"{total} 公平分 2 份 = ?",
            expected_answer=str(each),
            forbidden_spoiler_tokens=spoilers_for_int(each),
            socratic_hints=[
                "公平分就是两个人拿到的数量一模一样多哦！想想哪两个相同的数加起来等于总数？",
                f"看着十格阵，把 {total} 个正好切成同样多的两半，每一半有几个？",
                f"把 {total} 个公平分成 2 份，每人正好分到 {each} 个（{each} + {each} = {total}）！",
            ],
            visual_spec=MathVisualSpec(
                kind="ten_frame",
                icon_key=icon_key,
                secondary_icon_key=icon_key,
                frame_cells=20 if total > 10 else 10,
                primary_count=total,
                secondary_count=0,
                share_groups=2,
            ),
        )

    if skill_id == "fair_share_groups":
        groups = rng.choice([3, 4])
        each = rng.randint(2, 4) if difficulty <= 1 else rng.randint(2, 5)
        total = each * groups
        return MathProblem(
            problem_id=pid,
            stage="M3",
            skill_id="fair_share_groups",
            skill_title_zh=MATH_SKILL_TITLES_ZH["fair_share_groups"],
            prompt_zh=(
                f"小小分派员：桌上有 {total} {unit_zh}，要公平分给 {groups} 只小动物，"
                "每只小动物正好能分到几个？"
            ),
            equation_display=f"{total} 公平分 {groups} 份 = ?",
            expected_answer=str(each),
            forbidden_spoiler_tokens=spoilers_for_int(each),
            socratic_hints=[
                "试着一轮一轮给每只小动物各发 1 个，发完看看每只面前有几个？",
                "想想几份一模一样的数量合起来正好等于总数！",
                f"{total} 个公平分给 {groups} 份，每份正好是 {each} 个！",
            ],
            visual_spec=MathVisualSpec(
                kind="ten_frame",
                icon_key=icon_key,
                secondary_icon_key=icon_key,
                frame_cells=20 if total > 10 else 10,
                primary_count=total,
                secondary_count=0,
                share_groups=groups,
            ),
        )

    if skill_id == "balance_substitute":
        left_icon, left_name, right_icon, right_unit = rng.choice(_SUBSTITUTE_PAIRS)
        ratio = rng.choice([2, 3]) if difficulty <= 1 else rng.choice([2, 3, 4])
        left_cnt = rng.randint(2, 3) if ratio <= 3 else 2
        ans = ratio * left_cnt
        return MathProblem(
            problem_id=pid,
            stage="M3",
            skill_id="balance_substitute",
            skill_title_zh=MATH_SKILL_TITLES_ZH["balance_substitute"],
            prompt_zh=(
                f"等量代换小侦探：天平上 1 个{left_name}和 {ratio} {right_unit}一样重。"
                f"那么 {left_cnt} 个{left_name}和几{right_unit}一样重呢？"
            ),
            equation_display=f"1 个 = {ratio}，{left_cnt} 个 = ?",
            expected_answer=str(ans),
            forbidden_spoiler_tokens=spoilers_for_int(ans),
            socratic_hints=[
                f"把每个{left_name}都换成 {ratio} {right_unit}，数数一共有几组？",
                f"把 {left_cnt} 次 {ratio} 合起来加一加看看！",
                f"{left_cnt} 个{left_name}等于 {ans} {right_unit}！",
            ],
            visual_spec=MathVisualSpec(
                kind="balance_scale",
                icon_key=left_icon,
                secondary_icon_key=right_icon,
                left_total=ans,
                right_known=ratio,
                substitute_ratio=ratio,
                substitute_left_count=left_cnt,
            ),
        )

    if skill_id == "word_problem_2step":
        start_n = rng.randint(4, 7) if difficulty <= 1 else rng.randint(6, 10)
        add_n = rng.randint(2, 5)
        sub_n = rng.randint(1, min(4, start_n + add_n - 2))
        mid = start_n + add_n
        ans = mid - sub_n
        return MathProblem(
            problem_id=pid,
            stage="M3",
            skill_id="word_problem_2step",
            skill_title_zh=MATH_SKILL_TITLES_ZH["word_problem_2step"],
            prompt_zh=(
                f"两步小故事：公园长椅旁原来有 {start_n} 只小兔子，"
                f"又蹦来了 {add_n} 只，后来有 {sub_n} 只回家吃胡萝卜啦，现在还剩几只？"
            ),
            equation_display=f"{start_n} + {add_n} - {sub_n} = ?",
            expected_answer=str(ans),
            forbidden_spoiler_tokens=spoilers_for_int(ans),
            socratic_hints=[
                "一步一步来！先算出原来加上又来的数量，再拿走回家的数量。",
                f"第一步：{start_n} + {add_n} = {mid}；第二步再从 {mid} 里减掉 {sub_n}！",
                f"先加后减：{start_n} + {add_n} - {sub_n} = {ans}！",
            ],
            visual_spec=MathVisualSpec(
                kind="ten_frame",
                icon_key="rabbit",
                secondary_icon_key="star",
                frame_cells=20 if mid > 10 else 10,
                primary_count=start_n,
                secondary_count=add_n,
                break_ten_cross_out=sub_n,
            ),
        )

    if skill_id == "word_problem_1step":
        is_add = rng.choice([True, False])
        if is_add:
            ic_a, ic_b, tpl, verb, _, _ = rng.choice(_ONE_STEP_ADD_SCENES)
            a = rng.randint(3, 6) if difficulty <= 1 else rng.randint(6, 9)
            b = rng.randint(2, 4) if difficulty <= 1 else rng.randint(3, 6)
            ans = a + b
            return MathProblem(
                problem_id=pid,
                stage="M3",
                skill_id="word_problem_1step",
                skill_title_zh=MATH_SKILL_TITLES_ZH["word_problem_1step"],
                prompt_zh=tpl.format(a=a, b=b),
                equation_display=f"{a} + {b} = ?",
                expected_answer=str(ans),
                forbidden_spoiler_tokens=spoilers_for_int(ans),
                socratic_hints=[
                    f"先想一想：‘{verb}’会让数量变多还是变少？应该用加法还是减法？",
                    "把十格阵里的两种数量合起来看，满了 10 个可以凑成一整盒哦！",
                    f"{a} + {b} = {ans}！",
                ],
                visual_spec=MathVisualSpec(
                    kind="ten_frame",
                    icon_key=ic_a,
                    secondary_icon_key=ic_b,
                    frame_cells=20 if ans > 10 else 10,
                    primary_count=a,
                    secondary_count=b,
                    interactive_make_ten=ans > 10,
                ),
            )
        ic_a, ic_b, tpl, verb, _, _ = rng.choice(_ONE_STEP_SUB_SCENES)
        a = rng.randint(6, 10) if difficulty <= 1 else rng.randint(11, 16)
        b = rng.randint(2, min(5, a - 2)) if difficulty <= 1 else rng.randint(3, min(8, a - 3))
        ans = a - b
        return MathProblem(
            problem_id=pid,
            stage="M3",
            skill_id="word_problem_1step",
            skill_title_zh=MATH_SKILL_TITLES_ZH["word_problem_1step"],
            prompt_zh=tpl.format(a=a, b=b),
            equation_display=f"{a} - {b} = ?",
            expected_answer=str(ans),
            forbidden_spoiler_tokens=spoilers_for_int(ans),
            socratic_hints=[
                f"想一想：‘{verb}’会让数量变少，应该从原来的总数里往回数一数！",
                "在十格阵里逐个点掉离开的数量，数一数还剩几个没有划掉？",
                f"{a} - {b} = {ans}！",
            ],
            visual_spec=MathVisualSpec(
                kind="ten_frame",
                icon_key=ic_a,
                secondary_icon_key=ic_b,
                frame_cells=20 if a > 10 else 10,
                primary_count=10 if a > 10 else a,
                secondary_count=max(0, a - 10) if a > 10 else 0,
                break_ten_cross_out=b,
            ),
        )

    return None
