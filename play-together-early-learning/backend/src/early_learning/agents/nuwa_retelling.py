"""Offline picture-book adaptation of Huainanzi, Lanming Xun (覽冥訓)."""

import re


# Plain title requests use this edition. A crossover, pasted story or other named version
# should keep the family's own premise.
def requests_nuwa_retelling(idea: str) -> bool:
    return (
        re.fullmatch(
            r"(?:请|帮我|给我|重新|生成|画|讲|说|一遍|一个|一本|关于|《|\s)*"
            r"女[娲媧][补補]天(?:》|的|故事|神话|绘本|。|！|\s)*",
            idea,
        )
        is not None
    )


ART_STYLE = "Chinese mineral-pigment watercolor and fine ink lines on warm xuan paper"
CHARACTER = "Nüwa with dark braided hair, a rust-red robe and a jade-green sash"
SETTING = "a mythical Chinese river plain ringed by mountains under a wide sky"
PAGES = (
    (
        "远古的时候，撑住天地四方的柱子倒了，大地裂开一道道深沟。火光照红了山坡，河水漫过了屋门，人们互相搀扶着走上高地。",
        "Long ago the earth cracked, fires spread, and families climbed above the rising water.",
        ["earth", "water"],
        "Families helping one another up a hillside above flooded homes.",
    ),
    (
        "女娲沿着山脊一路寻找，收集了五种颜色的石头。她把石头放进火中，守着炉口，直到坚硬的石块熔成一道闪光的彩流。",
        "Nüwa gathered stones of five colors and heated them until they melted together.",
        ["stones", "colors"],
        "Nüwa tending a furnace, five colored stones glowing inside.",
    ),
    (
        "她带着炼好的五色石升上云端，沿着天空的破口一点一点补过去。地上的孩子抬起头，透过裂缝呼呼灌下来的风终于停了。",
        "High above the clouds, she sealed the broken sky with the glowing stone.",
        ["clouds", "sky"],
        "Nüwa closing the gap above the clouds with molten colored stone.",
    ),
    (
        "补好的天还需要支撑。女娲取来神鳌的四足，让它们分别立在大地的四方。抬头望去，云层稳稳停在山峰上，再也不往下沉了。",
        "She set four legs of the great turtle upright to hold the heavens steady.",
        ["four", "turtle"],
        "Four towering pillars at the horizons holding the bright sky steady.",
    ),
    (
        "冀州还有黑龙作乱，女娲赶去平息了龙患。她又把芦苇烧成灰，堆起来拦住洪水，直到田里的水一点点退回了河道。",
        "Nüwa overcame the black dragon and piled up reed ash to hold back the floods.",
        ["dragon", "reed"],
        "A distant retreating dragon silhouette and Nüwa banking reed ash beside the river.",
    ),
    (
        "人们从高地走回家，重新扶起篱笆，把种子埋进湿润的田里。小小的嫩芽破土时，四方的天空稳稳撑着，映在安静的河水中。",
        "Families returned to plant their fields beneath a steady sky and beside a peaceful river.",
        ["fields", "river"],
        "A child planting with family along a peaceful river, green shoots in wet soil.",
    ),
)
