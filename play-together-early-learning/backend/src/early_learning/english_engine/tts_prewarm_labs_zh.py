"""Exhaustive interactive math, spatial, toddler, and recap Chinese speech phrases for local Qwen3-TTS."""

from __future__ import annotations

from early_learning.curriculum.catalog import CORE_VOCAB, COUNTABLE_ICONS

_TODDLER_SHAPES: tuple[str, ...] = (
    "圆圆的圆形",
    "方方的正方形",
    "尖尖的三角形",
    "闪闪的五角星",
)

_SIZE_FRIENDS: tuple[tuple[str, str], ...] = (
    ("小熊", "只"),
    ("小黄鸭", "只"),
    ("草莓", "颗"),
    ("小恐龙", "只"),
    ("红苹果", "个"),
)

_SORT_ITEM_TARGETS: tuple[tuple[str, str], ...] = (
    ("草莓", "香甜水果"),
    ("小兔子", "可爱小动物"),
    ("香蕉", "香甜水果"),
    ("小橘猫", "可爱小动物"),
    ("红苹果", "香甜水果"),
    ("小熊", "可爱小动物"),
    ("小蓝车", "有轮子的车"),
    ("小青蛙", "森林小动物"),
    ("黄巴士", "有轮子的车"),
    ("小粉猪", "森林小动物"),
    ("小狗狗", "森林小动物"),
    ("红草莓", "红色和黄色"),
    ("绿青蛙", "蓝色和绿色"),
    ("小黄鸭", "红色和黄色"),
    ("蓝小鸟", "蓝色和绿色"),
    ("黄香蕉", "红色和黄色"),
    ("绿恐龙", "蓝色和绿色"),
)

_TODDLER_EN_NAMES_ZH: tuple[str, ...] = (
    "小鸭",
    "小猫",
    "小狗",
    "青蛙",
    "小熊",
    "兔子",
    "苹果",
    "香蕉",
    "小汽车",
    "巴士",
    "太阳",
    "星星",
)

_ORDINAL_ANIMALS: tuple[str, ...] = (
    "小黄鸭",
    "小兔子",
    "小恐龙",
    "小橘猫",
    "小狗狗",
    "小棕熊",
    "小青蛙",
    "小粉猪",
    "小狐狸",
)

_SHOP_CATALOG: tuple[tuple[str, int], ...] = (
    ("新鲜草莓", 3),
    ("脆甜红苹果", 4),
    ("星星陶瓷杯", 6),
    ("毛绒小黄鸭", 7),
    ("绿恐龙玩偶", 8),
    ("紫色遮阳帽", 9),
    ("复古小蓝车", 12),
    ("绘本小巴士", 15),
)


def _collect_flash_and_plate_phrases() -> list[str]:
    out: list[str] = ["这次让图案一直亮着，我们慢慢点一点，数清楚。"]
    for total in range(1, 7):
        out.append(f"骰子点阵上正好有 {total} 个！")
    for total in range(2, 11):
        for ga in range(1, total):
            out.append(f"{ga} 个和 {total - ga} 个合起来，正好是 {total} 个！")
    for whole in range(4, 11):
        for a in range(0, whole + 1):
            b = whole - a
            out.append(f"左盘 {a} 个，右盘 {b} 个，合起来是 {whole}！")
        for a in range(1, whole):
            b = whole - a
            out.append(f"左右交换！变成 {b} 和 {a}")
            out.append(f"{a} 和 {b} 已经收藏过啦！再搬走 1 个试试新分法吧！")
            for rem in range(1, whole - 1):
                out.append(f"太棒啦！找到新分法：{a} 和 {b} 合起来是 {whole}！还差 {rem} 种！")
        out.append(
            f"哇塞！你集齐了 {whole} 的全部 {whole - 1} 种分法！发现规律了吗：左盘多 1 个，右盘就少 1 个！"
        )
    return out


def _collect_toddler_guidance_phrases() -> list[str]:
    out: list[str] = []
    for door in _TODDLER_SHAPES:
        for target in _TODDLER_SHAPES:
            if door != target:
                out.append(f"哎呀卡住啦！那是{door}的门，再找找{target}的洞洞吧！")
    for _, unit in _SIZE_FRIENDS:
        for target_word in ("最小的", "中间大小的", "最大的"):
            out.append(f"仔细比一比个头哦，这一步要先找【{target_word}】那一{unit}！")
    for item_name, target_label in _SORT_ITEM_TARGETS:
        out.append(f"再看看哦，{item_name}应该去【{target_label}】的篮子里！")
    for wrong_zh in _TODDLER_EN_NAMES_ZH:
        for target_zh in _TODDLER_EN_NAMES_ZH:
            if wrong_zh != target_zh:
                out.append(f"这是{wrong_zh}。找找{target_zh}吧！")
    return out


def _collect_spatial_clock_phrases() -> list[str]:
    out: list[str] = [
        "蓝色的长分针还没对准哦！整点时蓝长针指着 12！",
        "蓝色的长分针还没对准哦！半点时蓝长针指着 6！",
    ]
    for hour in range(1, 13):
        out.append(f"红色的短时针要指着 {hour}（点钟盘上的数字 {hour} 就能拨过去）！")
    for row in range(1, 9):
        for col in range(2, 10):
            mystery = row * 10 + col
            out.append(f"猜对啦！左边加 1、上边加 10，藏起来的数字正好是 {mystery}！")
    for k in range(1, 6):
        out.append(f"看清楚方向！从【左边】数，第 {k} 只小动物是谁？点一点它！")
        out.append(f"再从最左边第 1 只开始，一只一只点着数到第 {k} 只试试！")
    for k in range(1, 5):
        out.append(f"转弯看右边！从【右边】数，第 {k} 只小动物是谁？点一点它！")
        out.append(f"再从最右边第 1 只开始，一只一只点着数到第 {k} 只试试！")
    for k in range(2, 5):
        out.append(f"注意‘几个’和‘第几个’的区别！请把左边【前 {k} 只】小动物全部点亮！")
        out.append(f"完全分清楚啦！‘前 {k} 只’是一共点亮 {k} 只小动物哦！")
        out.append(f"要从最左边第 1 只开始，连续把前面一共 {k} 只都点亮哦！")
    for animal in _ORDINAL_ANIMALS:
        out.append(f"找一找{animal}排在哪里，它的【左边前面】一共有几只小动物？")
        out.append(f"不算{animal}自己哦！只数站在它左边前面的小动物有几只？")
        for k in range(1, 6):
            out.append(f"眼神太准啦！从左边数第 {k} 只正好是{animal}！")
        for k in range(1, 5):
            out.append(f"眼神太准啦！从右边数第 {k} 只正好是{animal}！")
            out.append(f"真会观察！{animal}排在左边第 {k + 1} 只，所以它前面正好有 {k} 只！")
    return out


def _collect_number_line_and_shop_phrases() -> list[str]:
    out: list[str] = [
        "向右跳数字会越变越大，跟着小青蛙的落脚点再数一遍看看停在哪里？",
        "往左跳数字会越变越小，跟着小青蛙的落脚点倒数看看停在哪里？",
        "先想想能不能先选一张大面值纸币当主积木，再补上几枚小硬币凑齐哦！",
        "把盘子里的硬币面值加一加，是不是刚好跟标价一样多？",
        "把前面手拉手配成对的都遮住，只数后面多出来、独自站着的有几个？",
    ]
    hop_ranges = [
        (range(2, 7), range(2, 5), True, 10),
        (range(5, 11), range(2, 5), False, 10),
        (range(6, 14), range(3, 7), True, 20),
        (range(11, 19), range(3, 7), False, 20),
    ]
    for starts, deltas, is_add, line_max in hop_ranges:
        for start in starts:
            for delta in deltas:
                target = start + delta if is_add else start - delta
                valid = target <= line_max if is_add else (target >= 1 if line_max == 10 else target >= 2)
                if not valid:
                    continue
                dir_word = "往前" if is_add else "往回"
                side_phrase = "向右一格格" if is_add else "向左倒着"
                side_word = "向右往前" if is_add else "向左往回"
                out.append(f"小青蛙站在数轴的 {start} 上，{side_word}跳 {delta} 步，会落在数字几？")
                out.append(f"跳得太准啦！从 {start} {dir_word}跳 {delta} 步，正好落在 {target}！")
                out.append(f"点‘{dir_word}跳’帮小青蛙从 {start} 出发{side_phrase}跳过去，数清楚跳了几下哦！")
                out.append(f"从 {start} {dir_word}跳 {delta} 步，正好落在 {target} 上！")
    for t in range(1, 20):
        out.append(f"小青蛙要跳到数字 {t}，点一点绳子猜猜 {t} 大概藏在哪里呀？")
        out.append(f"小青蛙要跳到数字 {t}，点一点绳子猜猜 {t} 在哪里？")
    for line_max in (10, 20):
        for t in range(1, line_max):
            out.append(f"很接近啦！真正的 {t} 在绿旗位置，记住它离 {line_max // 2} 和 {line_max} 的距离哦！")
            near = "0" if t <= line_max // 2 else str(line_max)
            out.append(f"看看刻度就知道啦！{t} 在绿旗位置，它离 {near} 更近哦！")
    for tray_sum in range(0, 21):
        out.append(f"现在盘子里有 {tray_sum} 元，还不够哦，再添一点钱试试！")
        out.append(f"现在盘子里有 {tray_sum} 元，放多了一点点，点盘子里的钱可以拿回几张哦！")
    for item_name, price in _SHOP_CATALOG:
        out.append(f"绘本小商店：想买 {item_name}（标价 {price} 元），用 1 元、5 元、10 元凑出正好 {price} 元吧！")
        out.append(f"一共需要凑出正好 {price} 元就能把 {item_name} 带回家！")
        out.append(f"付款成功！正好凑齐 {price} 元，把{item_name}开心带回家啦！")
        if 3 <= price <= 9:
            change = 10 - price
            out.append(f"绘本小商店：{item_name} 标价 {price} 元，用 1 张 10 元纸币付款，应该找回几元钱呢？")
            out.append(f"想想凑 10 好朋友：{price} 元再添上几元就能凑成 10 元啦？")
            out.append(f"可以把 10 元换成十枚 1 元硬币，拿走 {price} 枚付账，手里还剩几枚？")
            out.append(f"10 元减去 {price} 元，应该找回 {change} 元！")
            out.append(f"小掌柜算得一分不差！10 元买 {price} 元的{item_name}，正好找回 {change} 元！")
    for top in range(5, 11):
        for diff in range(1, 5):
            bottom = top - diff
            if bottom < 2 and top < 7:
                continue
            if (top == 10 and bottom < 6) or bottom < 2:
                continue
            out.append(
                f"眼神太准啦！{top} 和 {bottom} 手拉手配对后，多出 {diff} 个（给下面再添 {diff} 个就一样多啦）！"
            )
            out.append(f"{top} 比 {bottom} 多出来 {diff} 个（{top} - {bottom} = {diff}）！")
            for _, unit_zh in COUNTABLE_ICONS:
                out.append(
                    f"上面排了 {top} {unit_zh}，下面排了 {bottom} 颗小星星。手拉手对齐配对后，上面比下面多出几个？"
                )
    return out


def collect_interactive_lab_chinese_phrases() -> list[str]:
    """Enumerate all interactive math, spatial, toddler, and transfer-tip Chinese phrases."""
    out: list[str] = []
    out.extend(_collect_flash_and_plate_phrases())
    out.extend(_collect_toddler_guidance_phrases())
    out.extend(_collect_spatial_clock_phrases())
    out.extend(_collect_number_line_and_shop_phrases())
    out.extend(
        [
            "去考考爸爸妈妈一道小算式，给他们讲讲刚才迷糊机器人波波错在哪里啦！",
            "用家里的勺子和筷子（或两种颜色积木）交替排一列规律小火车给爸妈猜吧！",
            "走到窗边看看远处的绿树，再拿身边的玩具或水果和家人数一数、击个掌吧！",
        ]
    )
    for whole in range(2, 11):
        out.append(f"拿 {whole} 块积木或水果分进左右两只手，考考家人一只手藏了几个吧！")
    for word in CORE_VOCAB:
        out.append(f"去房间里找一找和「{word.word}」有关的物品或动作，指给家人看并大声念出来吧！")
    return out
