export type ClockMinute = 0 | 15 | 30 | 45;
export type ClockLevel = 1 | 2 | 3;

export function pointerToClockAngle(
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number },
): number {
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  const dx = clientX - cx;
  const dy = clientY - cy;
  const deg = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
  return (deg + 360) % 360;
}

export function snapAngleToMinute(angleDeg: number, level: ClockLevel): ClockMinute {
  if (level === 1) return 0;
  if (level === 2) {
    return angleDeg >= 90 && angleDeg < 270 ? 30 : 0;
  }
  const quarter = Math.round(angleDeg / 90) % 4;
  return ([0, 15, 30, 45] as const)[quarter] ?? 0;
}

export function snapAngleToHour(angleDeg: number): number {
  const h = Math.round(angleDeg / 30) % 12;
  return h === 0 ? 12 : h;
}

export function addMinutes12h(
  hour: number,
  minute: ClockMinute,
  deltaMinutes: number,
): { hour: number; minute: ClockMinute } {
  const baseTotal = ((hour % 12) * 60 + minute + deltaMinutes + 720) % 720;
  const nextH = Math.floor(baseTotal / 60);
  const nextM = (baseTotal % 60) as ClockMinute;
  return { hour: nextH === 0 ? 12 : nextH, minute: nextM };
}
