"""Exhaustive fixed Chinese narration & prompt catalog for warm local Qwen3-TTS synthesis."""

from __future__ import annotations

from collections.abc import Iterable

from early_learning.english_engine.roleplay_catalog import ROLEPLAY_SCENARIOS
from early_learning.english_engine.tts_prewarm_english import FixedSpeechClip
from early_learning.english_engine.tts_prewarm_labs_zh import (
    collect_interactive_lab_chinese_phrases,
)

_STUDIO_NARRATIONS_ZH: tuple[str, ...] = (
    "姐姐你好呀！点下面你喜欢的彩色卡片，就可以开始玩啦！",
    "弟弟你好呀！点下面你喜欢的彩色卡片，就可以开始玩啦！",
    "姐姐，想再玩一次吗？可以点一下玩数学。",
    "姐姐，想再玩一次吗？可以点一下听英语。",
    "姐姐，想再玩一次吗？可以点一下玩数学，或者听英语。",
    "弟弟，想再玩一次吗？可以点一下玩数学。",
    "弟弟，想再玩一次吗？可以点一下听英语。",
    "弟弟，想再玩一次吗？可以点一下玩数学，或者听英语。",
    "宝宝数学角！喂小恐龙吃草莓、分篮子、排大小、帮图形宝宝找回家！",
    "听听英语，找找图片，还能一起拍手唱歌！",
    "数感实验室！快闪识数、青蛙跳数轴、自由分草莓，还有绘本小商店买东西！",
    "自然拼读屋！听押韵、26 字母自然音、CVC 词族滑块，还有高频词造句机！",
    "空间与时间工坊！动物排队第几个、魔法镜子对称画、拨小闹钟、百数表！",
    "客厅实物数学卡！18 个不重样的家庭小游戏，和爸爸妈妈一起玩！",
    "数学闯关屋！看图数一数，找一找规律。",
    "森林童话剧场！八部三幕英语舞台剧，拉开红丝绒大幕，和小动物一起演戏收集道具吧！",
    "18 张客厅日常英语卡！起床、吃水果、学动物跳跳还有睡前歌谣，随时换 3 张！",
    "和大人一起听英语，指一指水果，学小动物，唱歌谣。",
    "听英文整句拍图画，还有自然拼读积木，竖起小耳朵来闯关吧！",
    "听一听，点一点你听到的那张图。",
    "有声单词墙！点任意彩色图画，听好听的英语发音！",
    "短篇绘本屋！说说你想听的故事，一起把它画成一本书吧！",
    "故事窝晚安伴睡台！调暗灯光，听软绵绵的睡前连载故事，伴着轻柔八音盒安稳入睡吧！",
    "神笔涂色板！用小手指涂涂画画，把你的画变成水彩魔法画！",
    "家庭时光陪伴卡！和爸爸妈妈一起共读、散步、收玩具，打卡收获温暖小星星！",
    "小脚印成长相册！翻开看看你的水彩画、故事书和每一次长高突破的闪光脚印吧！",
    "周末亲子出游副驾驶！规划晴天和雨天两套行程，打印寻宝卡，把快乐留进成长册和晚安故事！",
    "太棒啦！今日陪伴打卡完成，收获亮晶晶的小星星！",
)

_CLOCK_STORIES: tuple[tuple[int, int, str], ...] = (
    (7, 0, "小兔子早上起床刷牙"),
    (8, 30, "背上小书包出发去游乐园"),
    (10, 0, "上午吃甜甜的草莓点心"),
    (12, 0, "香喷喷的午饭时间到"),
    (1, 30, "和小熊一起盖被子午睡"),
    (3, 30, "去公园荡秋千滑滑梯"),
    (6, 0, "全家人一起吃晚饭"),
    (8, 0, "听完睡前绘本准备睡觉"),
    (9, 30, "晚安月亮挂上天空"),
)

_SYMMETRY_NAMES: tuple[str, ...] = (
    "彩色蝴蝶",
    "暖心小红心",
    "森林小松树",
    "魔法小皇冠",
    "探索小火箭",
)

_DINO_SNACKS: tuple[str, ...] = ("颗草莓", "个红苹果", "根香蕉", "个鸡蛋")

_TODDLER_SHAPES: tuple[str, ...] = ("圆圆的圆形", "方方的正方形", "尖尖的三角形", "闪闪的五角星")

_SIZE_FRIENDS: tuple[tuple[str, str], ...] = (
    ("小熊", "只"),
    ("小黄鸭", "只"),
    ("草莓", "颗"),
    ("小恐龙", "只"),
    ("红苹果", "个"),
)

_SORT_THEMES_ZH: tuple[str, ...] = (
    "帮它们找篮子！水果放左边，小动物放右边！",
    "滴答滴答分类啦！会跑的车车放左边，小动物放右边！",
    "按颜色找回家！红色黄色放左边，蓝色绿色放右边！",
)

_SORT_ITEMS_ZH: tuple[str, ...] = (
    "草莓", "小兔子", "香蕉", "小橘猫", "红苹果", "小熊",
    "小蓝车", "小青蛙", "黄巴士", "小粉猪", "小狗狗",
    "红草莓", "绿青蛙", "小黄鸭", "蓝小鸟", "黄香蕉", "绿恐龙",
)

_STATIC_LAB_AND_COACH_ZH: tuple[str, ...] = (
    "大幕缓缓拉开，故事开始啦！",
    "点喇叭可以再听一遍。",
    "准备好了吗？点喇叭听题目，开启今天的森林小探险！",
    "再仔细看看每一步的算式哦！波波在哪一步算错啦？",
    "有声小绘本共读完成！耳朵和嘴巴都越来越灵啦 🌟",
    "再点一下喇叭听听发音，找找对应的图画朋友吧！",
    "这一关已记录。",
    "这张已跳过。",
    "这张先放一放，想玩时再试。",
    "已记录姐姐完成实景互动！一起击个掌吧！",
    "已记录弟弟完成实景互动！一起击个掌吧！",
    "没关系，明天换个玩具再试一次！",
    "看看图里一共有几个？没看清可以再看一次。",
    "火眼金睛看清楚！刚才一闪而过一共有几个图案？",
    "规律小火车开来啦！想一想，问号车厢应该坐谁呢？",
    "比一比，哪一边的图案更多呢？",
    "比一比，哪一边的图案更少呢？",
    "小眼睛看清楚，准备闪现啦！",
    "睁大眼睛看清楚，刚才一闪而过有几个图案？",
    "这次让骰子点阵一直亮着，我们慢慢点一点数清楚！",
    "这次让卡牌一直亮着，我们把左右两小堆合在一起慢慢数数看！",
    "差点就对啦！再闪一次给你看，记住骰子点阵的样子！",
    "差点就对啦！再闪一次给你看，试着分成两小堆一眼认出来！",
    "先点‘手拉手配对’，把前面配成对的遮住，只数右边孤单站着的多余图案哦！",
    "手拉手对齐啦，数一数右边多出几个？",
    "两个盘子里都至少放 1 个好朋友，再来收进藏宝盒哦！",
    "看看红短针和蓝长针指在哪里，现在小闹钟是几点啦？",
    "记住小口诀：短红针看几点，长蓝针指 12 是整点、指 6 是半点！",
    "百数表里藏起了一个神秘数字！看看它上下左右的邻居，猜猜问号里藏着几？",
    "看左右邻居：左边的数加 1 就是它，或者看上面一格加 10！",
    "中间虚线是魔法镜子！在右边点出和左边完全对称的格子！",
    "咦，照镜子看看左边对应的位置，那里是空白的哦，再点一下可以擦掉！",
    "小橘猫藏在哪张图里是坐在盒子的【上面】呢？点一点！",
    "小橘猫藏在哪张图里是躲在盒子的【里面】呢？点一点！",
    "找对啦！这只小橘猫稳稳地坐在盒子的【上面】！",
    "找对啦！这只小橘猫偷偷钻进了盒子的【里面】！",
    "这只在盒子里面哦，找找高高坐在盒子【上面】的那一只！",
    "这只在盒子上面哦，找找藏在盒子【里面】的那一只！",
    "太棒啦！所有宝贝都整整齐齐分进自己的篮子里啦！",
    "真棒！接下来点中间大小！",
    "真棒！接下来点最大的！",
    "真棒！接下来点最小的！",
    "小眼睛真棒，现在慢慢眨眨眼，看向窗外远远的地方，放松二十秒吧。",
    "这一轮五题快闪完成啦！让小眼睛眨一眨、望望窗外，再决定要不要继续玩吧。",
)


def collect_fixed_chinese_clips(
    *,
    extra_chinese_stories: Iterable[str] = (),
) -> list[FixedSpeechClip]:
    """Enumerate all fixed Chinese narrations and prompts keyed with style='story_zh'."""
    seen: set[FixedSpeechClip] = set()
    ordered: list[FixedSpeechClip] = []

    def _add(text: str) -> None:
        normalized = " ".join(text.strip().split())
        if not normalized:
            return
        clip = FixedSpeechClip(text=normalized, voice="marin", style="story_zh", speed=1.0)
        if clip not in seen:
            seen.add(clip)
            ordered.append(clip)

    # 1. Saved storybook Chinese narrations (highest priority!)
    for line in extra_chinese_stories:
        _add(line)

    # 2. Studio hub greetings & 13 studio narration cards
    for line in _STUDIO_NARRATIONS_ZH:
        _add(line)

    # 3. Forest Theater 24 Chinese stage cues (8 shows × 3 acts)
    for sc in ROLEPLAY_SCENARIOS:
        for act in sc.acts:
            _add(act.stage_cue_zh)

    # 4. Core fixed lab, spatial, and coach narrations
    for line in _STATIC_LAB_AND_COACH_ZH:
        _add(line)

    # 5. ClockLab stories & celebrations
    for hour, minute, story in _CLOCK_STORIES:
        time_zh = f"{hour} 点整" if minute == 0 else f"{hour} 点半"
        minute_zh = "12（整点）" if minute == 0 else "6（半点）"
        _add(f"{story}啦！请把小闹钟拨到 {time_zh}！")
        _add(f"拨得太准啦！红短针指着 {hour}，蓝长针指着 {minute_zh}，正好是 {time_zh}！")
        _add(f"认表小能手！现在正好是 {time_zh}！")

    # 6. SymmetryLab templates
    for name in _SYMMETRY_NAMES:
        _add(f"我们来画{name}！照着左边的样子，在镜子右边点出对称的另一半吧！")
        _add(f"哇！左右完全对称，你把{name}画得一模一样，真厉害！")

    # 7. HundredBoardLab skip counting & PlateSplitLab wholes
    for skip_step, max_target in ((2, 20), (5, 50), (10, 100)):
        _add(f"我们来 {skip_step} 个 {skip_step} 个跳着数！先点亮数字 {skip_step} 吧！")
        _add(f"太震撼啦！你完成了 {skip_step} 个一跳直到 {max_target}，快看百数表上亮起了整齐的竖条纹！")
    for whole in range(4, 11):
        _add(f"我们来找一找 {whole} 一共有几种不同的分盘方法吧！")

    # 8. Toddler Feed Dino, Shape Home, Size Order, Sort labs
    for snack in _DINO_SNACKS:
        for target in range(1, 6):
            _add(f"小恐龙肚子饿啦！请喂它正好 {target} {snack}！")
            _add(f"小恐龙想吃正好 {target} {snack}！")
            _add(f"啊呜啊呜！小恐龙正好吃了 {target} {snack}，吃得饱饱的，真棒！")
    for cnt in range(0, 6):
        _add(f"现在盘子里只有 {cnt} 个，小恐龙还没吃饱，再喂它几个吧！")
    for cnt in range(2, 7):
        _add(f"哎呀多放啦！现在有 {cnt} 个，点一下盘子里的果子拿回几个哦！")

    for shape_name in _TODDLER_SHAPES:
        _add(f"快帮{shape_name}宝宝找到和它一模一样的门洞回家吧！")
        _add(f"快帮{shape_name}宝宝找到和它一样的门洞回家！")
        _add(f"咔哒！{shape_name}宝宝正好钻进自己的小屋回家啦！")

    for friend, unit in _SIZE_FRIENDS:
        _add(f"帮三{unit}{friend}排排队！请按【从小到大】的顺序，先点最小的！")
        _add(f"帮三{unit}{friend}排排队！请按【从大到小】的顺序，先点最大的！")
        _add(f"帮三{unit}{friend}从小到大排排队！先点最小的！")
        _add(f"帮三{unit}{friend}从大到小排排队！先点最大的！")
        _add(f"排得太整齐啦！三{unit}{friend}按从小到大站好队啰！")
        _add(f"排得太整齐啦！三{unit}{friend}按从大到小站好队啰！")

    for prompt in _SORT_THEMES_ZH:
        _add(prompt)
    for item_name in _SORT_ITEMS_ZH:
        _add(f"放对啦，{item_name}回家啰！")

    # 9. Interactive math, spatial, toddler guidance, and real-world transfer phrases
    for line in collect_interactive_lab_chinese_phrases():
        _add(line)

    return ordered
