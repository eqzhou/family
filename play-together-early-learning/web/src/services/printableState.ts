export function nextWorksheetSeed(seed: number): number {
  return Number.isSafeInteger(seed) && seed >= 0 && seed < 2_147_483_647 ? seed + 1 : 0;
}

export function formatPrintableCheckinToast(res: {
  awarded: boolean;
  duplicate: boolean;
  capped: boolean;
  stars_earned: number;
}): string {
  if (res.awarded && res.stars_earned > 0) {
    return `纸面练习打卡成功！星星罐 +${res.stars_earned} ⭐`;
  }
  if (res.duplicate) {
    return "这套练习纸今天已经打过卡啦，换一套新题再挑战吧！";
  }
  if (res.capped) {
    return "今天的纸面打卡奖励已收满啦，休息一下明天继续～";
  }
  return "已记录纸面练习完成！";
}
