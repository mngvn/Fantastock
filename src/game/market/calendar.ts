/**
 * The New York Stock Exchange calendar, worked out from its published rules so that no
 * yearly table has to be kept up to date. Dates are 'YYYY-MM-DD' in New York.
 */
const DAY = 86_400_000;
const MINUTE = 60_000;
export const OPEN_MINUTE = 9 * 60 + 30;
const CLOSE_MINUTE = 16 * 60;
const EARLY_CLOSE_MINUTE = 13 * 60;

const utc = (date: string): number => Date.parse(`${date}T00:00:00Z`);
const toDate = (ms: number): string => new Date(ms).toISOString().slice(0, 10);
export const addDays = (date: string, days: number): string => toDate(utc(date) + days * DAY);
/** 0 is Sunday. */
export const weekday = (date: string): number => new Date(utc(date)).getUTCDay();

/** The nth given weekday of a month; n = -1 is the last. */
function nth(year: number, month: number, day: number, n: number): string {
  const first = `${year}-${String(month).padStart(2, '0')}-01`;
  if (n > 0) return addDays(first, ((day - weekday(first) + 7) % 7) + (n - 1) * 7);
  const last = toDate(Date.UTC(year, month, 0));
  return addDays(last, -((weekday(last) - day + 7) % 7));
}

/** Easter Sunday, by the anonymous Gregorian algorithm. */
function easter(y: number): string {
  const a = y % 19;
  const b = Math.floor(y / 100);
  const c = y % 100;
  const d = Math.floor(b / 4);
  const g = Math.floor((8 * b + 13) / 25);
  const h = (19 * a + b - d - g + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return toDate(Date.UTC(y, month - 1, day));
}

const holidayCache = new Map<number, Set<string>>();

function holidays(year: number): Set<string> {
  const cached = holidayCache.get(year);
  if (cached) return cached;
  // A Saturday holiday is taken on Friday and a Sunday one on Monday.
  const observed = (monthDay: string): string => {
    const date = `${year}-${monthDay}`;
    const day = weekday(date);
    return day === 6 ? addDays(date, -1) : day === 0 ? addDays(date, 1) : date;
  };
  const days = [
    nth(year, 1, 1, 3),
    nth(year, 2, 1, 3),
    addDays(easter(year), -2),
    nth(year, 5, 1, -1),
    observed('06-19'),
    observed('07-04'),
    nth(year, 9, 1, 1),
    nth(year, 11, 4, 4),
    observed('12-25'),
  ];
  // The exception: New Year's Day on a Saturday is not moved into the old year.
  if (weekday(`${year}-01-01`) !== 6) days.push(observed('01-01'));
  const set = new Set(days);
  holidayCache.set(year, set);
  return set;
}

export function isTradingDay(date: string): boolean {
  const day = weekday(date);
  return day !== 0 && day !== 6 && !holidays(Number(date.slice(0, 4))).has(date);
}

export function closeMinute(date: string): number {
  const year = Number(date.slice(0, 4));
  const early =
    date === addDays(nth(year, 11, 4, 4), 1) ||
    date === `${year}-12-24` ||
    (date === `${year}-07-03` && weekday(date) !== 5);
  return early ? EARLY_CLOSE_MINUTE : CLOSE_MINUTE;
}

/** Hours New York is behind UTC. Daylight time runs March to November and changes at 2 am. */
function offsetHours(date: string): number {
  const year = Number(date.slice(0, 4));
  return date >= nth(year, 3, 0, 2) && date < nth(year, 11, 0, 1) ? 4 : 5;
}

/** The instant of a New York wall-clock time, given as minutes after midnight. */
export function instant(date: string, minute: number): number {
  // Before 2 am, a day on which the clocks change is still on the old time.
  const offset = offsetHours(minute < 120 ? addDays(date, -1) : date);
  return utc(date) + (offset * 60 + minute) * MINUTE;
}

export const openAt = (date: string): number => instant(date, OPEN_MINUTE);
export const closeAt = (date: string): number => instant(date, closeMinute(date));

export function dateIn(ms: number): string {
  // Five hours covers both offsets except in the first hour of a summer day.
  const guess = toDate(ms - 5 * 60 * MINUTE);
  const next = addDays(guess, 1);
  return ms >= instant(next, 0) ? next : guess;
}

export function nextTradingDay(date: string): string {
  let next = addDays(date, 1);
  while (!isTradingDay(next)) next = addDays(next, 1);
  return next;
}

export function previousTradingDay(date: string): string {
  let previous = addDays(date, -1);
  while (!isTradingDay(previous)) previous = addDays(previous, -1);
  return previous;
}

export function isOpen(ms: number): boolean {
  const date = dateIn(ms);
  return isTradingDay(date) && ms >= openAt(date) && ms < closeAt(date);
}

/** The most recent day whose trading has started. */
export function currentSession(ms: number): string {
  const date = dateIn(ms);
  return isTradingDay(date) && ms >= openAt(date) ? date : previousTradingDay(date);
}

/** The most recent day whose trading has finished. */
export function lastClosedDay(ms: number): string {
  const session = currentSession(ms);
  return ms >= closeAt(session) ? session : previousTradingDay(session);
}

/** Trading days from one date to another, including both ends. */
export function tradingDays(from: string, to: string): string[] {
  const days: string[] = [];
  for (let date = isTradingDay(from) ? from : nextTradingDay(from); date <= to;) {
    days.push(date);
    date = nextTradingDay(date);
  }
  return days;
}

export interface TradingWeek {
  first: string;
  last: string;
}

/** The first full trading week that opens after a moment. */
export function weekAfter(ms: number): TradingWeek {
  const date = dateIn(ms);
  let monday = addDays(date, -((weekday(date) + 6) % 7));
  for (;;) {
    const first = isTradingDay(monday) ? monday : nextTradingDay(monday);
    if (openAt(first) > ms && first < addDays(monday, 5))
      return { first, last: previousTradingDay(addDays(monday, 5)) };
    monday = addDays(monday, 7);
  }
}
