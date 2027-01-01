// Local-date utilities. Date keys are always local YYYY-MM-DD strings.

export const DAY_MS = 24 * 60 * 60 * 1000;
export const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
/** Monday-first weekday labels indexed by JS day number (0 = Sunday). */
export const WEEKDAY_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const MONTH_LONG = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

export function toDateKey(input: Date | number): string {
  const date = typeof input === 'number' ? new Date(input) : input;
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function fromDateKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  if (!y || !m || !d) return new Date();
  return new Date(y, m - 1, d);
}

export function isValidDateKey(key: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return false;
  const date = fromDateKey(key);
  return toDateKey(date) === key;
}

export function startOfDay(input: Date | number): Date {
  const date = typeof input === 'number' ? new Date(input) : new Date(input.getTime());
  date.setHours(0, 0, 0, 0);
  return date;
}

export function endOfDay(input: Date | number): Date {
  const date = typeof input === 'number' ? new Date(input) : new Date(input.getTime());
  date.setHours(23, 59, 59, 999);
  return date;
}

export function dayStartMs(input: Date | number): number {
  return startOfDay(input).getTime();
}

export function dayEndMs(input: Date | number): number {
  return endOfDay(input).getTime();
}

export function dateKeyStartMs(key: string): number {
  return fromDateKey(key).getTime();
}

export function dateKeyEndMs(key: string): number {
  return endOfDay(fromDateKey(key)).getTime();
}

export function addDays(input: Date | number, amount: number): Date {
  const date = typeof input === 'number' ? new Date(input) : new Date(input.getTime());
  date.setDate(date.getDate() + amount);
  return date;
}

export function addDaysToKey(key: string, amount: number): string {
  return toDateKey(addDays(fromDateKey(key), amount));
}

export function addMonths(input: Date | number, amount: number, anchorDay?: number): Date {
  const date = typeof input === 'number' ? new Date(input) : new Date(input.getTime());
  const day = anchorDay ?? date.getDate();
  const targetMonth = date.getMonth() + amount;
  const result = new Date(date.getFullYear(), targetMonth, 1, date.getHours(), date.getMinutes(), date.getSeconds(), date.getMilliseconds());
  const lastDay = new Date(result.getFullYear(), result.getMonth() + 1, 0).getDate();
  result.setDate(Math.min(day, lastDay));
  return result;
}

export function addMonthsToKey(key: string, amount: number): string {
  const base = fromDateKey(key);
  return toDateKey(addMonths(base, amount, base.getDate()));
}

export function addYears(input: Date | number, amount: number, anchorDay?: number, anchorMonth?: number): Date {
  const date = typeof input === 'number' ? new Date(input) : new Date(input.getTime());
  const month = anchorMonth ?? date.getMonth();
  const day = anchorDay ?? date.getDate();
  const result = new Date(date.getFullYear() + amount, month, 1, date.getHours(), date.getMinutes(), date.getSeconds(), date.getMilliseconds());
  const lastDay = new Date(result.getFullYear(), month + 1, 0).getDate();
  result.setDate(Math.min(day, lastDay));
  return result;
}

export function startOfWeek(input: Date | number, weekStartsOn: 0 | 1 = 1): Date {
  const date = startOfDay(input);
  const day = date.getDay();
  const diff = (day - weekStartsOn + 7) % 7;
  return addDays(date, -diff);
}

export function startOfMonth(input: Date | number): Date {
  const date = typeof input === 'number' ? new Date(input) : input;
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

export function endOfMonth(input: Date | number): Date {
  const date = typeof input === 'number' ? new Date(input) : input;
  return new Date(date.getFullYear(), date.getMonth() + 1, 0, 23, 59, 59, 999);
}

export function startOfYear(input: Date | number): Date {
  const date = typeof input === 'number' ? new Date(input) : input;
  return new Date(date.getFullYear(), 0, 1);
}

export function daysInMonth(year: number, monthIndex: number): number {
  return new Date(year, monthIndex + 1, 0).getDate();
}

export function isSameMonth(a: Date | number, b: Date | number): boolean {
  const da = typeof a === 'number' ? new Date(a) : a;
  const db = typeof b === 'number' ? new Date(b) : b;
  return da.getFullYear() === db.getFullYear() && da.getMonth() === db.getMonth();
}

export function differenceInCalendarDays(aKey: string, bKey: string): number {
  const a = fromDateKey(aKey);
  const b = fromDateKey(bKey);
  const utcA = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const utcB = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((utcA - utcB) / DAY_MS);
}

export function weekdayOfKey(key: string): number {
  return fromDateKey(key).getDay();
}

/** Combines a local date key and HH:mm time into a local epoch timestamp. */
export function combineDateAndTime(dateKey: string, time: string): number {
  const [y, m, d] = dateKey.split('-').map(Number);
  const [hours, minutes] = time.split(':').map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1, hours ?? 0, minutes ?? 0, 0, 0).getTime();
}

export function splitTimestamp(ms: number): { dateKey: string; time: string } {
  const d = new Date(ms);
  return { dateKey: toDateKey(d), time: `${pad2(d.getHours())}:${pad2(d.getMinutes())}` };
}

export function formatDateKey(key: string | null | undefined, style: 'short' | 'medium' | 'long' | 'weekday' = 'medium'): string {
  if (!key) return '';
  const date = fromDateKey(key);
  const now = new Date();
  const todayKey = toDateKey(now);
  if (key === todayKey) return 'Today';
  if (key === addDaysToKey(todayKey, 1)) return 'Tomorrow';
  if (key === addDaysToKey(todayKey, -1)) return 'Yesterday';
  if (style === 'short') return `${MONTH_SHORT[date.getMonth()]} ${date.getDate()}`;
  if (style === 'long') return `${WEEKDAY_LONG[date.getDay()]}, ${MONTH_LONG[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}`;
  if (style === 'weekday') return `${WEEKDAY_SHORT[date.getDay()]}, ${MONTH_SHORT[date.getMonth()]} ${date.getDate()}`;
  const sameYear = date.getFullYear() === now.getFullYear();
  return `${MONTH_SHORT[date.getMonth()]} ${date.getDate()}${sameYear ? '' : `, ${date.getFullYear()}`}`;
}

export function formatDateKeyFull(key: string | null | undefined): string {
  if (!key) return '';
  const date = fromDateKey(key);
  return `${WEEKDAY_SHORT[date.getDay()]}, ${MONTH_SHORT[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}`;
}

export function formatTimestamp(ms: number, withDate = false): string {
  const d = new Date(ms);
  const time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  if (!withDate) return time;
  return `${MONTH_SHORT[d.getMonth()]} ${d.getDate()}, ${time}`;
}

export function formatTimeString(time: string | null | undefined): string {
  if (!time) return '';
  const [h, m] = time.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return time;
  const date = new Date(2000, 0, 1, h, m);
  return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

export function formatDuration(totalSeconds: number, options?: { compact?: boolean }): string {
  const seconds = Math.max(0, Math.round(totalSeconds));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  if (options?.compact) {
    if (hours > 0) return `${hours}h ${minutes > 0 ? `${minutes}m` : ''}`.trim();
    if (minutes > 0) return `${minutes}m`;
    return `${secs}s`;
  }
  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0) return `${minutes}m ${secs > 0 && seconds < 60 ? `${secs}s` : ''}`.trim();
  return `${secs}s`;
}

/** Formats a countdown clock: MM:SS, or H:MM:SS for an hour or more. */
export function formatClock(totalSeconds: number): string {
  const seconds = Math.max(0, Math.round(totalSeconds));
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) return `${h}:${pad2(m)}:${pad2(s)}`;
  return `${pad2(m)}:${pad2(s)}`;
}

export interface ClockParts {
  hours: number;
  minutes: number;
  seconds: number;
}

/** Splits a duration into hour, minute and second parts. */
export function splitClockSeconds(totalSeconds: number): ClockParts {
  const seconds = Math.max(0, Math.round(totalSeconds));
  return {
    hours: Math.floor(seconds / 3600),
    minutes: Math.floor((seconds % 3600) / 60),
    seconds: seconds % 60,
  };
}

/** Formats a countdown clock as HH:MM:SS, always showing hours, minutes and seconds. */
export function formatCountdown(totalSeconds: number): string {
  const { hours, minutes, seconds } = splitClockSeconds(totalSeconds);
  return `${pad2(hours)}:${pad2(minutes)}:${pad2(seconds)}`;
}

export function formatHoursDecimal(totalSeconds: number): string {
  const hours = totalSeconds / 3600;
  if (hours >= 10) return hours.toFixed(0);
  return hours.toFixed(1);
}

export function getGreeting(date: Date = new Date()): string {
  const hour = date.getHours();
  if (hour < 5) return 'Good night';
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  if (hour < 21) return 'Good evening';
  return 'Good night';
}

export function getMonthGrid(year: number, monthIndex: number, weekStartsOn: 0 | 1 = 1): string[] {
  const first = new Date(year, monthIndex, 1);
  const offset = (first.getDay() - weekStartsOn + 7) % 7;
  const start = addDays(first, -offset);
  return Array.from({ length: 42 }, (_, index) => toDateKey(addDays(start, index)));
}

export function getWeekDays(anchorKey: string, weekStartsOn: 0 | 1 = 1): string[] {
  const start = startOfWeek(fromDateKey(anchorKey), weekStartsOn);
  return Array.from({ length: 7 }, (_, index) => toDateKey(addDays(start, index)));
}

export function getLastNDaysKeys(n: number, endKey: string = toDateKey(new Date())): string[] {
  const keys: string[] = [];
  for (let i = n - 1; i >= 0; i -= 1) keys.push(addDaysToKey(endKey, -i));
  return keys;
}

export function getDayRangeMs(key: string): { startMs: number; endMs: number } {
  return { startMs: dateKeyStartMs(key), endMs: dateKeyEndMs(key) };
}

export function startOfWeekMs(input: Date | number): number {
  return startOfWeek(input, 1).getTime();
}

export function clampNumber(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}
