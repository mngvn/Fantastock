import { describe, expect, it } from 'vitest';
import {
  closeAt,
  currentSession,
  dateIn,
  isOpen,
  isTradingDay,
  lastClosedDay,
  openAt,
  tradingDays,
  weekAfter,
} from '@/game/market/calendar';
import { noon, sandboxAdvance, sandboxMarket, sandboxNews } from '@/game/market/sandbox';
import { BENCHMARK, SECTORS, STOCKS } from '@/game/market/universe';

describe('stock universe', () => {
  it('has hundreds of well-formed, unique entries', () => {
    expect(STOCKS.length).toBeGreaterThan(300);
    expect(new Set(STOCKS.map((s) => s.symbol)).size).toBe(STOCKS.length);
    for (const s of STOCKS) {
      expect(s.symbol).toMatch(/^[A-Z.]{1,5}$/);
      expect(s.name.length, s.symbol).toBeGreaterThan(0);
      expect(s.price, s.symbol).toBeGreaterThan(0);
      expect(s.swing, s.symbol).toBeGreaterThan(0.4);
      expect(s.swing, s.symbol).toBeLessThan(8);
      expect(SECTORS).toContain(s.sector);
    }
  });
});

describe('trading calendar', () => {
  // Published NYSE holidays.
  it.each([
    [
      '2025',
      '2025-01-01 2025-01-20 2025-02-17 2025-04-18 2025-05-26 2025-06-19 2025-07-04 2025-09-01 2025-11-27 2025-12-25',
    ],
    [
      '2026',
      '2026-01-01 2026-01-19 2026-02-16 2026-04-03 2026-05-25 2026-06-19 2026-07-03 2026-09-07 2026-11-26 2026-12-25',
    ],
    [
      '2027',
      '2027-01-01 2027-01-18 2027-02-15 2027-03-26 2027-05-31 2027-06-18 2027-07-05 2027-09-06 2027-11-25 2027-12-24',
    ],
  ])('knows the %s holidays and no others', (year, list) => {
    const open = new Set(tradingDays(`${year}-01-01`, `${year}-12-31`));
    const closed: string[] = [];
    for (let d = Date.UTC(Number(year), 0, 1); d < Date.UTC(Number(year) + 1, 0, 1); d += 864e5) {
      const date = new Date(d);
      const iso = date.toISOString().slice(0, 10);
      if (![0, 6].includes(date.getUTCDay()) && !open.has(iso)) closed.push(iso);
    }
    expect(closed).toEqual(list.split(' '));
  });

  it('does not close the day before a Saturday New Year', () => {
    expect(isTradingDay('2021-12-31')).toBe(true);
  });

  it('agrees with the real New York clock all year, daylight saving included', () => {
    const clock = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/New_York',
      dateStyle: 'short',
      timeStyle: 'short',
      hourCycle: 'h23',
    });
    for (const day of tradingDays('2026-01-01', '2026-12-31')) {
      expect(clock.format(openAt(day))).toBe(`${day}, 09:30`);
    }
    for (let ms = Date.UTC(2026, 0, 1); ms < Date.UTC(2027, 0, 1); ms += 37 * 60_000) {
      expect(dateIn(ms)).toBe(clock.format(ms).slice(0, 10));
    }
    expect(clock.format(closeAt('2026-11-27'))).toBe('2026-11-27, 13:00');
  });

  it('knows when the market is open', () => {
    expect(isOpen(openAt('2026-03-10'))).toBe(true);
    expect(isOpen(openAt('2026-03-10') - 1)).toBe(false);
    expect(isOpen(closeAt('2026-03-10'))).toBe(false);
    expect(currentSession(openAt('2026-03-09') - 1)).toBe('2026-03-06');
    expect(lastClosedDay(openAt('2026-03-10'))).toBe('2026-03-09');
  });

  it('finds the next whole week, around holidays', () => {
    expect(weekAfter(noon('2026-03-04'))).toEqual({ first: '2026-03-09', last: '2026-03-13' });
    expect(weekAfter(openAt('2026-03-09') - 1)).toEqual({
      first: '2026-03-09',
      last: '2026-03-13',
    });
    expect(weekAfter(openAt('2026-03-09'))).toEqual({ first: '2026-03-16', last: '2026-03-20' });
    expect(weekAfter(noon('2026-01-16'))).toEqual({ first: '2026-01-20', last: '2026-01-23' });
    expect(weekAfter(noon('2026-03-27'))).toEqual({ first: '2026-03-30', last: '2026-04-02' });
  });
});

describe('sandbox market', () => {
  const now = noon('2026-03-04');

  it('gives the same answer every time and differs between seeds', () => {
    const a = sandboxMarket(7, now).quote('AAPL');
    sandboxMarket(7, sandboxAdvance(now, 30)).quote('AAPL');
    expect(sandboxMarket(7, now).quote('AAPL')).toEqual(a);
    expect(sandboxMarket(8, now).quote('AAPL')).not.toEqual(a);
  });

  it('never shows the future', () => {
    const market = sandboxMarket(7, now);
    expect(market.bar('AAPL', '2026-03-04')).not.toBeNull();
    expect(market.bar('AAPL', '2026-03-05')).toBeNull();
  });

  it('has believable days for every stock', () => {
    const market = sandboxMarket(3, now);
    const days = tradingDays('2025-07-01', '2026-03-04');
    for (const { symbol, swing } of STOCKS) {
      const bars = days.map((d) => market.bar(symbol, d)!);
      for (const b of bars) {
        expect(b.l).toBeLessThanOrEqual(Math.min(b.o, b.c));
        expect(b.h).toBeGreaterThanOrEqual(Math.max(b.o, b.c));
        expect(b.l).toBeGreaterThan(0);
      }
      const moves = bars.slice(1).map((b, i) => (b.c / bars[i]!.c - 1) * 100);
      const spread = Math.sqrt(moves.reduce((s, m) => s + m * m, 0) / moves.length);
      expect(spread, symbol).toBeGreaterThan(swing * 0.4);
      expect(spread, symbol).toBeLessThan(swing * 2.4);
    }
  });

  it('writes news that matches how the price moved', () => {
    const news = sandboxNews(3, now, 60);
    expect(news.length).toBeGreaterThan(50);
    const market = sandboxMarket(3, now);
    let right = 0;
    for (const n of news) {
      expect(n.headline).not.toMatch(/[{}]/);
      const bar = market.bar(n.symbol, n.date)!;
      const before = tradingDays('2025-07-01', n.date).at(-2)!;
      if (bar.c > market.bar(n.symbol, before)!.c === n.good) right++;
    }
    expect(right / news.length).toBeGreaterThan(0.85);
    expect(news.some((n) => n.symbol === BENCHMARK)).toBe(false);
  });
});
