// Calendar dates as 'YYYY-MM-DD' strings (local days). Weeks start on Monday.
const DAY = 86_400_000;
const toUTC = (s) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
const fromUTC = (t) => new Date(t).toISOString().slice(0, 10);

export const addDays = (s, n) => fromUTC(toUTC(s) + n * DAY);
export const weekday = (s) => (new Date(toUTC(s)).getUTCDay() + 6) % 7; // 0 = Monday
export const weekStart = (s) => addDays(s, -weekday(s));
export const daysBetween = (a, b) => Math.round((toUTC(b) - toUTC(a)) / DAY);
export const weekDates = (start) => Array.from({ length: 7 }, (_, i) => addDays(start, i));
export function today(now = new Date()) {
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}
