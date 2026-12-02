/** Session lengths she can choose: 5-minute steps up to an hour, then 15-minute steps to 2 hours. */
export const SESSION_MINUTES = [10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 75, 90, 105, 120];

/** 45 → "45 min", 60 → "1 hr", 90 → "1 hr 30". */
export function minutesLabel(m: number): string {
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return rest ? `${h} hr ${rest}` : `${h} hr`;
}
