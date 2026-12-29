import { describe, expect, it } from 'vitest';
import { closeAt, openAt } from '@/game/market/calendar';
import type { Bar, Market } from '@/game/market/market';
import { sandboxAdvance, sandboxMarket } from '@/game/market/sandbox';
import {
  cancelOrder,
  newPortfolio,
  placeOrder,
  portfolioValue,
  settle,
  START_CENTS,
  type OrderInput,
  type Portfolio,
} from '@/game/practice/portfolio';
import { Rng } from '@/game/rng';

const order = (over: Partial<OrderInput> = {}): OrderInput => ({
  symbol: 'AAPL',
  side: 'buy',
  type: 'market',
  units: 10_000,
  priceCents: null,
  ...over,
});

/** A market with exactly the prices a test needs. 2026-03-02 is a Monday. */
function fixed(now: number, price: number, bars: Record<string, Bar> = {}): Market {
  return {
    now,
    quote: () => ({ price, previousClose: price, at: now }),
    bar: (_s, date) => bars[date] ?? null,
  };
}
const flat = (n: number): Bar => ({ o: n, h: n, l: n, c: n });
const monNoon = openAt('2026-03-02') + 9_000_000;
const tueNoon = openAt('2026-03-03') + 9_000_000;
const start = () => newPortfolio('live', monNoon, 1);

describe('orders', () => {
  it('fills a market order at once while the market is open', () => {
    const p = placeOrder(start(), order(), fixed(monNoon, 100));
    expect(p.cash).toBe(START_CENTS - 100_000);
    expect(p.positions.AAPL).toEqual({ units: 10_000, costCents: 100_000 });
    expect(p.orders).toEqual([]);
  });

  it('holds a market order placed in the evening until the next open', () => {
    const evening = closeAt('2026-03-02') + 3_600_000;
    let p = placeOrder(start(), order(), fixed(evening, 100));
    expect(p.orders).toHaveLength(1);
    p = settle(p, fixed(openAt('2026-03-03') + 60_000, 111, { '2026-03-03': flat(110) }));
    expect(p.trades[0]).toMatchObject({ priceCents: 11_000, at: openAt('2026-03-03') });
  });

  it('fills an order placed before the opening bell on the same day', () => {
    const early = openAt('2026-03-03') - 3_600_000;
    const placed = placeOrder(start(), order(), fixed(early, 100));
    const p = settle(placed, fixed(tueNoon, 105, { '2026-03-03': flat(103) }));
    expect(p.trades[0]?.priceCents).toBe(10_300);
  });

  it.each([
    ['limit', 'buy', 9_500, { o: 100, h: 101, l: 94, c: 99 }, 9_500],
    ['limit', 'buy', 9_500, { o: 93, h: 101, l: 92, c: 99 }, 9_300],
    ['limit', 'buy', 9_500, { o: 100, h: 101, l: 96, c: 99 }, null],
    ['stop', 'buy', 10_500, { o: 100, h: 106, l: 99, c: 101 }, 10_500],
  ] as const)('a %s %s at %i fills at the right price', (type, side, priceCents, bar, expected) => {
    const placed = placeOrder(start(), order({ type, side, priceCents }), fixed(monNoon, 100));
    expect(placed.orders).toHaveLength(1);
    const after = settle(placed, fixed(closeAt('2026-03-03') + 1, bar.c, { '2026-03-03': bar }));
    expect(after.trades[0]?.priceCents ?? null).toBe(expected);
  });

  it('sells through a stop when the price falls, at the open if it gapped past', () => {
    const owned = placeOrder(start(), order(), fixed(monNoon, 100));
    const stop = placeOrder(
      owned,
      order({ side: 'sell', type: 'stop', priceCents: 9_000 }),
      fixed(monNoon, 100),
    );
    const p = settle(
      stop,
      fixed(closeAt('2026-03-03') + 1, 84, { '2026-03-03': { o: 85, h: 86, l: 80, c: 84 } }),
    );
    expect(p.trades.at(-1)).toMatchObject({ priceCents: 8_500, gainCents: -15_000 });
    expect(p.positions).toEqual({});
  });

  it('does not fill from a price that is older than the order', () => {
    const p = placeOrder(start(), order(), {
      ...fixed(monNoon, 100),
      quote: () => ({ price: 100, previousClose: 99, at: monNoon - 600_000 }),
    });
    expect(p.orders).toHaveLength(1);
  });

  it('refuses what you cannot afford or do not own', () => {
    const m = fixed(monNoon, 100);
    expect(() => placeOrder(start(), order({ units: 2_000_000 }), m)).toThrow(/enough cash/);
    expect(() => placeOrder(start(), order({ side: 'sell' }), m)).toThrow(/do not own/);
    expect(() => placeOrder(start(), order({ symbol: 'NOPE' }), m)).toThrow(/not available/);
    const owned = placeOrder(start(), order(), m);
    const selling = placeOrder(
      owned,
      order({ side: 'sell', type: 'limit', priceCents: 20_000 }),
      m,
    );
    expect(() => placeOrder(selling, order({ side: 'sell' }), m)).toThrow(/do not own/);
    expect(cancelOrder(selling, selling.orders[0]!.id).orders).toEqual([]);
  });

  it('keeps a holding worth the same through a stock split', () => {
    const owned = placeOrder(start(), order(), fixed(monNoon, 1000));
    const stop = placeOrder(
      owned,
      order({ side: 'sell', type: 'stop', priceCents: 90_000 }),
      fixed(monNoon, 1000),
    );
    const market = { ...fixed(tueNoon, 101), splits: [{ id: 3, symbol: 'AAPL', ratio: 10 }] };
    const p = settle(settle(stop, market), market);
    expect(p.positions.AAPL).toEqual({ units: 100_000, costCents: 1_000_000 });
    expect(p.orders[0]).toMatchObject({ units: 100_000, priceCents: 9_000 });
    expect(portfolioValue(p, () => 101)).toBe(START_CENTS + 10_000);
  });

  it('cancels a waiting buy that has become too expensive', () => {
    const evening = closeAt('2026-03-02') + 1;
    const placed = placeOrder(start(), order({ units: 1_000_000 }), fixed(evening, 100));
    const p = settle(placed, fixed(tueNoon, 120, { '2026-03-03': flat(120) }));
    expect(p.trades[0]?.note).toMatch(/not enough cash/);
    expect(p.cash).toBe(START_CENTS);
  });
});

describe('a long sandbox run', () => {
  it('never creates or destroys money, whatever is traded', () => {
    const rng = new Rng(5);
    const symbols = ['AAPL', 'TSLA', 'KO', 'SPY', 'COIN', 'PFE'];
    let p: Portfolio = newPortfolio('sandbox', 0, 42);
    let steps = 0;
    for (let day = 0; day < 80; day++) {
      const market = sandboxMarket(p.sandbox!.seed, p.sandbox!.now);
      for (let i = 0; i < 3; i++) {
        const symbol = rng.pick(symbols);
        const price = Math.round(market.quote(symbol)!.price * 100);
        const type = rng.pick(['market', 'limit', 'stop'] as const);
        const side = rng.pick(['buy', 'sell'] as const);
        try {
          p = placeOrder(
            p,
            {
              symbol,
              side,
              type,
              units: rng.die(40_000),
              priceCents: type === 'market' ? null : Math.round(price * (0.95 + rng.next() * 0.1)),
            },
            market,
          );
          steps++;
        } catch {
          // Refused orders are part of the exercise.
        }
      }
      // Cash plus cost of what is held equals the starting money plus every realised gain.
      const cost = Object.values(p.positions).reduce((n, h) => n + h.costCents, 0);
      const gains = p.trades.reduce((n, t) => n + (t.gainCents ?? 0), 0);
      expect(p.cash + cost).toBe(START_CENTS + gains);
      expect(p.cash).toBeGreaterThanOrEqual(0);
      const now = sandboxAdvance(p.sandbox!.now, 1);
      p = settle({ ...p, sandbox: { ...p.sandbox!, now } }, sandboxMarket(42, now));
    }
    expect(steps).toBeGreaterThan(80);
    expect(p.history).toHaveLength(80);
    const last = sandboxMarket(42, p.sandbox!.now);
    expect(portfolioValue(p, (s) => last.quote(s)!.price)).toBeGreaterThan(0);
  });

  it('gives the same result whether time moves daily or all at once', () => {
    const begin = newPortfolio('sandbox', 0, 9);
    const market = sandboxMarket(9, begin.sandbox!.now);
    let p = placeOrder(begin, order(), market);
    const price = Math.round(market.quote('NVDA')!.price * 97);
    p = placeOrder(p, order({ symbol: 'NVDA', type: 'limit', priceCents: price }), market);
    let daily = p;
    for (let i = 1; i <= 20; i++)
      daily = settle(daily, sandboxMarket(9, sandboxAdvance(p.sandbox!.now, i)));
    const jump = settle(p, sandboxMarket(9, sandboxAdvance(p.sandbox!.now, 20)));
    expect(jump.trades.map((t) => t.symbol)).toEqual(daily.trades.map((t) => t.symbol));
    expect(jump.history.at(-1)!.index).toBe(daily.history.at(-1)!.index);
    expect(jump.history).toHaveLength(daily.history.length);
  });
});
