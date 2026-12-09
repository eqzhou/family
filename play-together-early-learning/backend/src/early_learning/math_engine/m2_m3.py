"""Stage M2 and M3 deterministic math builders plus Buggy Robot audit challenge."""

from __future__ import annotations

import random
import uuid

from early_learning.curriculum.catalog import MATH_SKILL_TITLES_ZH
from early_learning.math_engine.m0_m1 import spoilers_for_int
from early_learning.math_engine.models import (
    BuggyRobotProblem,
    BuggyStep,
    MathProblem,
    MathVisualSpec,
)


def build_m2_m3_problem(
    skill_id: str,
    pid: str,
    rng: random.Random,
    icon_key: str,
    unit_zh: str,
) -> MathProblem:
    """Build M2 or M3 math problem with exact SVG visual specs."""
    title = MATH_SKILL_TITLES_ZH.get(skill_id, skill_id)

    if skill_id == "place_value_20":
        ones = rng.randint(1, 9)
        ans_int = 10 + ones
        return MathProblem(
            problem_id=pid,
            stage="M2",
            skill_id=skill_id,
            skill_title_zh=title,
            prompt_zh=f"左边装满了一整盒 10 个，右边还有 {ones} {unit_zh}，合起来是多少？",
            equation_display=f"10 + {ones} = ?",
            expected_answer=str(ans_int),
            forbidden_spoiler_tokens=spoilers_for_int(ans_int),
            socratic_hints=[
                "左边满满一盒不用重数，它代表 1 个‘十’哦！",
                f"1 个十和 {ones} 个一合在一起，十位是 1，个位是 {ones}，读作十……？",
                f"1 个十加 {ones} 个一就是 {ans_int}！",
            ],
            visual_spec=MathVisualSpec(
                kind="ten_frame",
                icon_key=icon_key,
                frame_cells=20,
                primary_count=10,
                secondary_count=ones,
            ),
        )

    if skill_id == "make_ten_add":
        a = rng.randint(7, 9)
        need = 10 - a
        b = rng.randint(need + 1, 8)
        ans_int = a + b
        leftover = b - need
        return MathProblem(
            problem_id=pid,
            stage="M2",
            skill_id=skill_id,
            skill_title_zh=title,
            prompt_zh=f"凑十法闯关：{a} {unit_zh}加上 {b} 个，先搬几个过去把左边凑满 10 呢？算出总数吧！",
            equation_display=f"{a} + {b} = ?",
            expected_answer=str(ans_int),
            forbidden_spoiler_tokens=spoilers_for_int(ans_int),
            socratic_hints=[
                f"点一点双十格阵：左边有 {a} 个，还空着 {need} 格才满 10，先从右边借 {need} 个过来吧！",
                f"右边原来的 {b} 个借走了 {need} 个凑成 10，右边还剩 {leftover} 个，10 加 {leftover} 是多少？",
                f"把 {b} 分成 {need} 和 {leftover}，{a}+{need}=10，10+{leftover}={ans_int}！",
            ],
            visual_spec=MathVisualSpec(
                kind="ten_frame",
                icon_key=icon_key,
                secondary_icon_key="star",
                frame_cells=20,
                primary_count=a,
                secondary_count=b,
                interactive_make_ten=True,
            ),
        )

    if skill_id == "break_ten_sub":
        whole = rng.randint(12, 16)
        ones = whole - 10
        sub = rng.randint(ones + 2, 9)
        ans_int = whole - sub
        from_ten = 10 - sub
        return MathProblem(
            problem_id=pid,
            stage="M2",
            skill_id=skill_id,
            skill_title_zh=title,
            prompt_zh=f"破十法小挑战：一共有 {whole} {unit_zh}，拿走 {sub} 个，还剩几个？",
            equation_display=f"{whole} - {sub} = ?",
            expected_answer=str(ans_int),
            forbidden_spoiler_tokens=spoilers_for_int(ans_int),
            socratic_hints=[
                f"零散的 {ones} 个不够拿走 {sub} 个怎么办？先从整盒的 10 个里面拿走 {sub} 个试试！",
                f"10 拿走 {sub} 还剩 {from_ten} 个，再把旁边原来的 {ones} 个合起来是多少？",
                f"10 - {sub} = {from_ten}，再加上 {ones}，一共还剩 {ans_int} 个！",
            ],
            visual_spec=MathVisualSpec(
                kind="number_bond",
                icon_key=icon_key,
                whole=whole,
                part_a=sub,
                part_b=ans_int,
                missing_slot="part_b",
            ),
        )

    if skill_id == "balance_logic":
        right_known = rng.randint(3, 7)
        missing = rng.randint(2, 6)
        left_total = right_known + missing
        return MathProblem(
            problem_id=pid,
            stage="M2",
            skill_id=skill_id,
            skill_title_zh=title,
            prompt_zh=f"要让天平两边一样重！左边重 {left_total}，右边已经放了 {right_known}，神秘盒子里代表几？",
            equation_display=f"{left_total} = {right_known} + [?]",
            expected_answer=str(missing),
            forbidden_spoiler_tokens=spoilers_for_int(missing),
            socratic_hints=[
                "天平平平的，说明左边加起来和右边加起来一模一样多哦！",
                f"右边已经有 {right_known} 了，再往上添几个就能追上左边的 {left_total}？",
                f"{right_known} 加上 {missing} 等于 {left_total}，神秘盒子是 {missing}！",
            ],
            visual_spec=MathVisualSpec(
                kind="balance_scale",
                icon_key=icon_key,
                left_total=left_total,
                right_known=right_known,
            ),
        )

    if skill_id == "reverse_story":
        eaten = rng.randint(2, 5)
        remain = rng.randint(3, 6)
        original = eaten + remain
        return MathProblem(
            problem_id=pid,
            stage="M3",
            skill_id="reverse_story",
            skill_title_zh=MATH_SKILL_TITLES_ZH["reverse_story"],
            prompt_zh=(
                f"逆向小侦探：刚刚吃掉了 {eaten} {unit_zh}，盘子里还剩下 {remain} 个，"
                "想一想，没吃之前盘子里【原来】一共有几个？"
            ),
            equation_display=f"? - {eaten} = {remain}",
            expected_answer=str(original),
            forbidden_spoiler_tokens=spoilers_for_int(original),
            socratic_hints=[
                "别被‘吃掉了’骗住啦！没吃之前数量肯定比剩下的更多，要把吃掉的和剩下的合起来看！",
                f"看着十格阵，把吃掉的 {eaten} 个和剩下的 {remain} 个合在一起数数看！",
                f"吃掉的 {eaten} 个加剩下的 {remain} 个，原来一共有 {original} 个！",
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
        each = rng.randint(2, 5)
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
                f"看着五格阵/十格阵，把 {total} 个正好切成同样多的两半，每一半有几个？",
                f"把 {total} 个公平分成 2 份，每人正好分到 {each} 个（{each} + {each} = {total}）！",
            ],
            visual_spec=MathVisualSpec(
                kind="ten_frame",
                icon_key=icon_key,
                secondary_icon_key="star_blue",
                frame_cells=10,
                primary_count=each,
                secondary_count=each,
            ),
        )

    start_n = rng.randint(6, 9)
    delta_n = rng.randint(3, 6)
    ans_int = start_n + delta_n
    return MathProblem(
        problem_id=pid,
        stage="M3",
        skill_id="word_problem_1step",
        skill_title_zh=MATH_SKILL_TITLES_ZH["word_problem_1step"],
        prompt_zh=f"故事巴士上坐着 {start_n} 只小动物，到森林站又上来了 {delta_n} 只，现在车上一共有几只？",
        equation_display=f"{start_n} + {delta_n} = ?",
        expected_answer=str(ans_int),
        forbidden_spoiler_tokens=spoilers_for_int(ans_int),
        socratic_hints=[
            "先想一想：‘又上来了’会让车上的小动物变多还是变少？应该用加法还是减法？",
            f"用凑十法试试：{start_n} 再来 {10 - start_n} 只就坐满 10 个座位啦！",
            f"{start_n} + {delta_n} = {ans_int}，车上一共有 {ans_int} 只小动物！",
        ],
        visual_spec=MathVisualSpec(
            kind="ten_frame",
            icon_key="rabbit",
            secondary_icon_key="bear",
            frame_cells=20,
            primary_count=start_n,
            secondary_count=delta_n,
            interactive_make_ten=True,
        ),
    )


def create_buggy_robot_case(
    skill_id: str = "make_ten_add", seed: int | None = None
) -> BuggyRobotProblem:
    """Create a Stage M0/M2 adaptive AI-literacy error-spotting challenge."""
    rng = random.Random(seed)
    if skill_id in ("count_1_5", "subitize_5", "compare_amount", "pattern_ab", "count_6_10"):
        a = rng.randint(2, 4)
        b = rng.randint(2, 4)
        true_ans = a + b
        wrong_ans = a + b + 1
        steps = [
            BuggyStep(
                step_index=0,
                text_zh=f"第一步：波波先摆出了 {a} 颗小星星",
                math_expr=f"左边有 {a} 颗",
            ),
            BuggyStep(
                step_index=1,
                text_zh=f"第二步：波波接着数右边 {b} 颗时，把同一颗星星重复数了两次！",
                math_expr=f"右边数成了 {b + 1} 颗（?）",
            ),
            BuggyStep(
                step_index=2, text_zh="第三步：波波写下了总数", math_expr=f"{a} + {b} = {wrong_ans}"
            ),
        ]
        return BuggyRobotProblem(
            problem_id=f"buggy-{uuid.uuid4().hex[:8]}",
            skill_id=skill_id,
            intro_voice_zh=(
                f"迷糊机器人波波算 {a} + {b} 竟然得出了 {wrong_ans}！"
                "小老师，机器有时候也会数错哦，快帮它点出哪一步出错啦？"
            ),
            question_expr=f"{a} + {b} = ?",
            steps=steps,
            buggy_step_index=1,
            robot_wrong_answer=str(wrong_ans),
            true_answer=str(true_ans),
            explain_fix_zh=(
                f"好眼力！点数要‘手口一致、不重不漏’，右边只有 {b} 颗，"
                f"{a} 加 {b} 真正答案是 {true_ans} 哦！"
            ),
        )

    a = rng.choice([7, 8, 9])
    need = 10 - a
    b = rng.randint(need + 2, 7)
    true_ans = a + b
    wrong_ans = 10 + b
    steps = [
        BuggyStep(
            step_index=0,
            text_zh=f"第一步：先看 {a} 还差 {need} 就能凑满 10",
            math_expr=f"{a} + {need} = 10",
        ),
        BuggyStep(
            step_index=1,
            text_zh=f"第二步：从 {b} 借走 {need} 后，波波以为 {b} 还是原来的 {b} 没变少！",
            math_expr=f"剩下的还是 {b}（?）",
        ),
        BuggyStep(
            step_index=2,
            text_zh="第三步：把 10 和剩下的数加起来",
            math_expr=f"10 + {b} = {wrong_ans}",
        ),
    ]
    return BuggyRobotProblem(
        problem_id=f"buggy-{uuid.uuid4().hex[:8]}",
        skill_id=skill_id,
        intro_voice_zh=(
            f"哎呀！迷糊机器人波波算 {a} + {b} 算出了 {wrong_ans}！"
            "小侦探，AI 也会犯糊涂哦，快帮它点出哪一步开始出错了？"
        ),
        question_expr=f"{a} + {b} = ?",
        steps=steps,
        buggy_step_index=1,
        robot_wrong_answer=str(wrong_ans),
        true_answer=str(true_ans),
        explain_fix_zh=(
            f"抓得太准啦！从 {b} 里面借走 {need} 个去凑 10 后，"
            f"只剩下 {b - need} 个啦，所以真正答案是 10 + {b - need} = {true_ans}！"
        ),
    )
