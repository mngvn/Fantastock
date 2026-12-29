import 'server-only';
import { currentSession, isOpen, previousTradingDay } from '@/game/market/calendar';
import type { Market } from '@/game/market/market';
import { sandboxHistory, sandboxNews, type NewsItem } from '@/game/market/sandbox';
import { STOCKS } from '@/game/market/universe';
import { closesOn } from './market-data';

/** Prices for a whole screen of stocks, kept small because it is fetched often. */
export interface Board {
  now: number;
  open: boolean;
  /** Symbol to price, change today in percent, change over five days in percent, and time. */
  quotes: Record<string, [price: number, day: number, week: number | null, at: number]>;
  news: NewsItem[];
}

const round = (n: number): number => Math.round(n * 100) / 100;

export async function makeBoard(market: Market, sandboxSeed: number | null): Promise<Board> {
  let then = currentSession(market.now);
  for (let i = 0; i < 5; i++) then = previousTradingDay(then);
  const closes = sandboxSeed === null ? await closesOn(then) : null;
  const quotes: Board['quotes'] = {};
  for (const { symbol } of STOCKS) {
    const q = market.quote(symbol);
    if (!q) continue;
    const start = closes ? closes.get(symbol) : market.bar(symbol, then)?.c;
    quotes[symbol] = [
      q.price,
      round((q.price / q.previousClose - 1) * 100),
      start ? round((q.price / start - 1) * 100) : null,
      q.at,
    ];
  }
  return {
    now: market.now,
    open: isOpen(market.now),
    quotes,
    news: sandboxSeed === null ? [] : sandboxNews(sandboxSeed, market.now, 5),
  };
}

export type History = { date: string; close: number }[];

export function sandboxPriceHistory(market: Market, symbol: string, days = 250): History {
  const dates = sandboxHistory(market.now, days);
  const last = dates.at(-1);
  return dates.map((date) => ({
    date,
    // Today's point is the price now. Its close has not happened yet.
    close: date === last ? market.quote(symbol)!.price : market.bar(symbol, date)!.c,
  }));
}
