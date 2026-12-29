import { z } from 'zod';
import { RuleError } from '../errors';
import {
  closeAt,
  currentSession,
  dateIn,
  isOpen,
  nextTradingDay,
  openAt,
  tradingDays,
} from '../market/calendar';
import type { Market } from '../market/market';
import { SANDBOX_START, noon } from '../market/sandbox';
import { BENCHMARK, findStock, getStock } from '../market/universe';

/**
 * Practice trading with pretend money. Money is whole cents and share counts are whole
 * thousandths, so nothing is lost to rounding however many trades are made.
 */
export const START_CENTS = 10_000_000;
const SHARE_UNIT = 1000;
const MAX_ORDERS = 25;
const MAX_TRADES = 500;
const FRESH_MS = 2 * 60_000;

export const orderInputSchema = z.object({
  symbol: z.string().max(6),
  side: z.enum(['buy', 'sell']),
  type: z.enum(['market', 'limit', 'stop']),
  /** Thousandths of a share. */
  units: z.number().int().min(1).max(1_000_000_000),
  /** Trigger price in cents for limit and stop orders. */
  priceCents: z.number().int().min(1).max(100_000_000).nullable(),
});
export type OrderInput = z.infer<typeof orderInputSchema>;

const orderSchema = orderInputSchema.extend({
  id: z.number().int(),
  placedAt: z.number(),
  /** Days up to this one have already been checked. */
  checked: z.string().nullable(),
});
export type Order = z.infer<typeof orderSchema>;

export const portfolioSchema = z.object({
  schema: z.literal(1),
  market: z.enum(['live', 'sandbox']),
  /** Sandbox only: the pretend date and the seed its prices come from. */
  sandbox: z.object({ seed: z.number().int(), now: z.number() }).nullable(),
  cash: z.number().int(),
  positions: z.record(
    z.string(),
    z.object({ units: z.number().int().positive(), costCents: z.number().int().nonnegative() }),
  ),
  orders: z.array(orderSchema),
  trades: z.array(
    z.object({
      id: z.number().int(),
      at: z.number(),
      symbol: z.string(),
      side: z.enum(['buy', 'sell']),
      units: z.number().int(),
      priceCents: z.number().int(),
      /** Profit or loss made by a sale. */
      gainCents: z.number().int().nullable(),
      note: z.string().nullable(),
    }),
  ),
  nextId: z.number().int(),
  /** Value at each day's close, next to what the same money in the index would be worth. */
  history: z.array(
    z.object({ date: z.string(), value: z.number().int(), index: z.number().int() }),
  ),
  startedAt: z.number(),
  indexStart: z.number().nullable(),
  /** The last stock split already applied to these shares. */
  splitCursor: z.number().int().default(0),
});
export type Portfolio = z.infer<typeof portfolioSchema>;

export function newPortfolio(
  market: 'live' | 'sandbox',
  now: number,
  seed: number,
  splitCursor = 0,
): Portfolio {
  const start = market === 'sandbox' ? noon(SANDBOX_START) : now;
  return {
    schema: 1,
    market,
    sandbox: market === 'sandbox' ? { seed, now: start } : null,
    cash: START_CENTS,
    positions: {},
    orders: [],
    trades: [],
    nextId: 1,
    history: [],
    startedAt: start,
    indexStart: null,
    splitCursor,
  };
}

const cents = (dollars: number): number => Math.round(dollars * 100);
export const amountCents = (units: number, priceCents: number): number =>
  Math.round((units * priceCents) / SHARE_UNIT);

export function portfolioValue(p: Portfolio, price: (symbol: string) => number | null): number {
  return Object.entries(p.positions).reduce((sum, [symbol, position]) => {
    const now = price(symbol);
    // An unknown price counts at cost, so a data gap never looks like a loss.
    return sum + (now === null ? position.costCents : amountCents(position.units, cents(now)));
  }, p.cash);
}

/** Shares that open sell orders have already promised. */
const promised = (p: Portfolio, symbol: string): number =>
  p.orders.filter((o) => o.side === 'sell' && o.symbol === symbol).reduce((n, o) => n + o.units, 0);

export function placeOrder(prev: Portfolio, input: OrderInput, market: Market): Portfolio {
  const p = structuredClone(prev);
  if (!findStock(input.symbol)) throw new RuleError('That stock is not available here.');
  const quote = market.quote(input.symbol);
  if (!quote) throw new RuleError('There is no price for that stock yet. Try again shortly.');
  if (input.type !== 'market' && input.priceCents === null)
    throw new RuleError('Choose a price for this order.');
  if (input.side === 'sell') {
    const free = (p.positions[input.symbol]?.units ?? 0) - promised(p, input.symbol);
    if (input.units > free)
      throw new RuleError(
        free > 0
          ? `You can sell up to ${free / SHARE_UNIT} shares.`
          : 'You do not own any to sell.',
      );
  } else {
    const price = input.type === 'market' ? cents(quote.price) : input.priceCents!;
    if (amountCents(input.units, price) > p.cash)
      throw new RuleError('You do not have enough cash for that.');
  }
  if (p.orders.length >= MAX_ORDERS) throw new RuleError('Cancel an open order first.');
  p.orders.push({
    ...input,
    priceCents: input.type === 'market' ? null : input.priceCents,
    id: p.nextId++,
    placedAt: market.now,
    checked: null,
  });
  return settle(p, market);
}

export function cancelOrder(prev: Portfolio, id: number): Portfolio {
  if (!prev.orders.some((o) => o.id === id)) throw new RuleError('That order is already gone.');
  return { ...prev, orders: prev.orders.filter((o) => o.id !== id) };
}

function fill(p: Portfolio, order: Order, priceCents: number, at: number): void {
  p.orders = p.orders.filter((o) => o.id !== order.id);
  const total = amountCents(order.units, priceCents);
  const held = p.positions[order.symbol];
  let gainCents: number | null = null;
  let note: string | null = null;
  if (order.side === 'buy') {
    if (total > p.cash) {
      note = 'Cancelled: the price moved and there was not enough cash.';
    } else {
      p.cash -= total;
      p.positions[order.symbol] = {
        units: (held?.units ?? 0) + order.units,
        costCents: (held?.costCents ?? 0) + total,
      };
    }
  } else if (!held || held.units < order.units) {
    note = 'Cancelled: the shares were already sold.';
  } else {
    const cost = Math.round((held.costCents * order.units) / held.units);
    gainCents = total - cost;
    p.cash += total;
    if (held.units === order.units) delete p.positions[order.symbol];
    else {
      held.units -= order.units;
      held.costCents -= cost;
    }
  }
  const { symbol, side } = order;
  p.trades.push({
    id: p.nextId++,
    at,
    symbol,
    side,
    units: note ? 0 : order.units,
    priceCents,
    gainCents,
    note,
  });
  if (p.trades.length > MAX_TRADES) p.trades.splice(0, p.trades.length - MAX_TRADES);
}

/** The price an order gets at a given market price, or null when it is not triggered. */
function triggered(order: Order, price: number): boolean {
  if (order.type === 'market') return true;
  const wantsLow = (order.type === 'limit') === (order.side === 'buy');
  return wantsLow ? price <= order.priceCents! : price >= order.priceCents!;
}

/**
 * Bring a portfolio up to date: fill orders that should have filled since last time and
 * record each finished day. Safe to call as often as you like.
 */
export function settle(prev: Portfolio, market: Market): Portfolio {
  const p = structuredClone(prev);
  applySplits(p, market);
  const today = currentSession(market.now);
  const open = isOpen(market.now);

  // Whole days that passed since each order was placed or last checked, oldest day first.
  const firstDay = (o: Order): string => {
    if (o.checked) return nextTradingDay(o.checked);
    const placed = dateIn(o.placedAt);
    return o.placedAt < openAt(currentSession(openAt(placed))) ||
      currentSession(o.placedAt) !== placed
      ? nextTradingDay(currentSession(o.placedAt))
      : nextTradingDay(placed);
  };
  const starts = p.orders.map(firstDay).sort();
  if (starts[0] && starts[0] <= today) {
    for (const date of tradingDays(starts[0], today)) {
      const finished = market.now >= closeAt(date);
      for (const order of [...p.orders]) {
        if (firstDay(order) > date) continue;
        const bar = market.bar(order.symbol, date);
        if (!bar) continue;
        if (triggered(order, cents(bar.o))) {
          fill(p, order, cents(bar.o), openAt(date));
          continue;
        }
        const wantsLow = (order.type === 'limit') === (order.side === 'buy');
        // While a day is still running its high and low may not be final, so only a finished
        // day may be judged by them; the live price below covers the rest.
        if (finished) {
          if (triggered(order, cents(wantsLow ? bar.l : bar.h)))
            fill(p, order, order.priceCents!, closeAt(date));
          else order.checked = date;
        }
      }
    }
  }
  if (open) {
    for (const order of [...p.orders]) {
      const quote = market.quote(order.symbol);
      // An order may only fill at a price from about when it was placed or later.
      if (quote && quote.at >= order.placedAt - FRESH_MS && triggered(order, cents(quote.price)))
        fill(p, order, cents(quote.price), market.now);
    }
  }

  recordHistory(p, market);
  return p;
}

/** After a 10-for-1 split, one share at $100 is ten at $10. Past trades follow, so sums still add up. */
function applySplits(p: Portfolio, market: Market): void {
  for (const { id, symbol, ratio } of market.splits ?? []) {
    if (id <= p.splitCursor) continue;
    p.splitCursor = id;
    const units = (n: number) => Math.max(1, Math.round(n * ratio));
    const price = (n: number) => Math.max(1, Math.round(n / ratio));
    const held = p.positions[symbol];
    if (held) held.units = units(held.units);
    for (const order of p.orders)
      if (order.symbol === symbol) {
        order.units = units(order.units);
        if (order.priceCents !== null) order.priceCents = price(order.priceCents);
      }
    for (const trade of p.trades)
      if (trade.symbol === symbol && trade.units > 0) {
        trade.units = units(trade.units);
        trade.priceCents = price(trade.priceCents);
      }
  }
}

function recordHistory(p: Portfolio, market: Market): void {
  p.indexStart ??= market.quote(BENCHMARK)?.price ?? null;
  if (p.indexStart === null) return;
  const last = p.history.at(-1)?.date;
  const first = last ? nextTradingDay(last) : currentSession(p.startedAt);
  const today = currentSession(market.now);
  if (first > today) return;
  for (const date of tradingDays(first, today)) {
    if (market.now < closeAt(date)) break;
    const index = market.bar(BENCHMARK, date);
    // Trades made after this day would make its value wrong, so work back from them.
    const then = holdingsAt(p, closeAt(date));
    const missing = Object.keys(then.positions).some((s) => !market.bar(s, date));
    if (!index || missing) break;
    p.history.push({
      date,
      value: portfolioValue(then, (s) => market.bar(s, date)!.c),
      index: Math.round((START_CENTS * index.c) / p.indexStart),
    });
  }
}

/** The portfolio as it stood at an earlier moment, found by undoing later trades. */
function holdingsAt(p: Portfolio, at: number): Portfolio {
  const later = p.trades.filter((t) => t.at > at && t.units > 0);
  if (later.length === 0) return p;
  const then = structuredClone(p);
  for (const t of later.reverse()) {
    const total = amountCents(t.units, t.priceCents);
    const sign = t.side === 'buy' ? -1 : 1;
    then.cash -= sign * total;
    const units = (then.positions[t.symbol]?.units ?? 0) + sign * t.units;
    const costCents = Math.max(0, (then.positions[t.symbol]?.costCents ?? 0) + sign * total);
    if (units > 0) then.positions[t.symbol] = { units, costCents };
    else delete then.positions[t.symbol];
  }
  return then;
}

/** Symbols whose prices are needed to bring this portfolio up to date. */
export const portfolioSymbols = (p: Portfolio): string[] => [
  ...new Set([BENCHMARK, ...Object.keys(p.positions), ...p.orders.map((o) => o.symbol)]),
];

export function sectorShares(
  p: Portfolio,
  price: (symbol: string) => number | null,
): { sector: string; cents: number }[] {
  const totals = new Map<string, number>();
  for (const [symbol, { units, costCents }] of Object.entries(p.positions)) {
    const now = price(symbol);
    const { sector } = getStock(symbol);
    const worth = now === null ? costCents : amountCents(units, cents(now));
    totals.set(sector, (totals.get(sector) ?? 0) + worth);
  }
  return [...totals]
    .map(([sector, value]) => ({ sector, cents: value }))
    .sort((a, b) => b.cents - a.cents);
}
