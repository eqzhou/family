export function nextWorksheetSeed(seed: number): number {
  return Number.isSafeInteger(seed) && seed >= 0 && seed < 2_147_483_647 ? seed + 1 : 0;
}
