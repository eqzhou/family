"""Friendly Chinese labels for curriculum, lab, storybook, and living-room skills."""

from __future__ import annotations

FRIENDLY_SKILL_ZH: dict[str, str] = {
    "count_1_5": "1–5 点数",
    "subitize_5": "五格一眼识数",
    "flash_subitize": "快闪识数",
    "compare_amount": "比多比少",
    "compare_diff": "比多几个",
    "pattern_ab": "规律小火车",
    "count_6_10": "6–10 十格阵",
    "bonds_5": "5 的分合",
    "bonds_10": "凑 10 好朋友",
    "plate_split": "自由分盘",
    "add_sub_10": "10 以内加减",
    "place_value_20": "11–20 十进位",
    "number_line_hop": "青蛙跳数轴",
    "number_line_estimate": "数轴估位雷达",
    "make_ten_add": "凑十法进位加",
    "break_ten_sub": "破十法退位减",
    "mini_shop_coins": "小商店买东西",
    "balance_logic": "等臂天平推理",
    "balance_substitute": "天平等量代换",
    "word_problem_1step": "生活一步应用题",
    "word_problem_2step": "生活两步应用题",
    "reverse_story": "逆向还原求原来",
    "fair_share": "公平分一半",
    "fair_share_groups": "多份公平分",
    "ordinal_queue": "排队第几个",
    "symmetry_mirror": "魔法对称画",
    "clock_time": "认读小闹钟",
    "hundred_skip": "百数表跳数",
    "buggy_robot_audit": "给迷糊机器人挑错",
    "magic_canvas_prompting": "神笔英文作画",
    "micro_story": "英语绘本共读",
    "magic_canvas": "英语画笔练习",
    "illustrated_storybook": "AI 短篇绘本",
    "phonemic_rhyme": "英语押韵磨耳朵",
    "phonics_letters": "26 字母自然音",
    "cvc_word_family": "CVC 词族滑块拼读",
    "sight_words_build": "高频词自主造句",
    "roleplay_theater": "森林童话舞台剧",
    "toddler_feed": "喂小恐龙按数取物",
    "toddler_sort": "分类装篮子",
    "toddler_size": "大小排排队",
    "toddler_shape": "图形宝宝找家",
    "toddler_position": "小猫躲猫猫方位",
    "toddler_en_listen": "宝宝英语听音找图",
    "toddler_en_chant": "宝宝英语歌谣",
    "living_room_en_tpr": "客厅动作听指令",
    "living_room_en_wakeup": "客厅英语·早安伸懒腰",
    "living_room_en_brush": "客厅英语·刷牙洗脸歌",
    "living_room_en_hat": "客厅英语·穿戴 Put On",
    "living_room_en_fruit": "客厅英语·水果品尝会",
    "living_room_en_milk": "客厅英语·干杯喝牛奶",
    "living_room_en_more": "客厅英语·礼貌 Please",
    "living_room_en_frog": "客厅英语·青蛙跳跳操",
    "living_room_en_bear": "客厅英语·大棕熊散步",
    "living_room_en_bird": "客厅英语·小鸟定格操",
    "living_room_en_red_blue": "客厅英语·红蓝寻宝",
    "living_room_en_box": "客厅英语·藏猫猫 In/On",
    "living_room_en_body": "客厅英语·摸鼻拍拍手",
    "living_room_en_clap_chant": "客厅英语·拍手转圈谣",
    "living_room_en_duck_chant": "客厅英语·小黄鸭谣",
    "living_room_en_bus_chant": "客厅英语·小巴士谣",
    "living_room_en_star": "客厅英语·晚安星星谣",
    "living_room_en_goodnight": "客厅英语·玩具道晚安",
    "living_room_en_cat_pet": "客厅英语·轻抚小猫咪",
}


def resolve_friendly_skill_label(skill_id: str) -> str | None:
    """Return a display-ready Chinese badge label for a skill, or None for raw vocab cards."""
    if skill_id in FRIENDLY_SKILL_ZH:
        return FRIENDLY_SKILL_ZH[skill_id]
    if skill_id.startswith("living_room_en_"):
        return "客厅实景英语互动"
    if skill_id.startswith("living_room_"):
        return "客厅实景数学互动"
    return None
