import {
  closeAt,
  currentSession,
  isTradingDay,
  nextTradingDay,
  openAt,
  previousTradingDay,
  tradingDays,
} from './calendar';
import type { Bar, Market } from './market';
import { BENCHMARK, getStock, STOCKS, type Sector, type Stock } from './universe';

/**
 * The practice market. Every price follows from a seed and a date, so nothing is stored and a
 * game can be moved forward a day or a week at a time. Stocks share a market factor and a
 * sector factor, and now and then a news story moves one of them.
 */
export const SANDBOX_START = '2026-01-05';
/** Prices begin before the game does, so charts have a past. */
const HISTORY_START = '2025-07-01';

function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  return (h ^ (h >>> 16)) >>> 0;
}
const uniform = (text: string): number => (hash(text) + 0.5) / 4294967296;
/** A standard normal value, by Box and Muller. */
const normal = (text: string): number =>
  Math.sqrt(-2 * Math.log(uniform(`${text}|a`))) * Math.cos(2 * Math.PI * uniform(`${text}|b`));

export interface NewsItem {
  date: string;
  symbol: string;
  headline: string;
  good: boolean;
}

const GOOD: Record<'any' | 'fund', string[]> & Partial<Record<Sector, string[]>> = {
  any: [
    '{n} beats earnings forecasts and raises its outlook',
    '{n} announces a large share buyback',
    'Analysts upgrade {n} after a strong quarter',
    '{n} wins a contract its rivals wanted',
  ],
  Technology: ['{n} unveils a product that sells out in hours'],
  Health: ['{n} reports strong results from a late-stage trial'],
  Energy: ['{n} makes its biggest discovery in a decade'],
  Consumer: ['Shoppers queue around the block for {n}'],
  fund: ['Money pours into {s} as its sector rallies'],
};
const BAD: typeof GOOD = {
  any: [
    '{n} misses earnings forecasts and cuts its outlook',
    'The chief executive of {n} steps down without warning',
    'Regulators open an investigation into {n}',
    'Analysts downgrade {n}, citing rising costs',
  ],
  Technology: ['An outage takes {n} services offline for hours'],
  Health: ['{n} halts a trial over safety concerns'],
  Energy: ['A spill shuts down a major {n} site'],
  Consumer: ['{n} recalls one of its best sellers'],
  fund: ['Investors pull money from {s} as its sector slides'],
};

const DAILY_NEWS_CHANCE = 0.012;

interface Day {
  /** Overnight move, then the move during the day, as log returns. */
  gap: number;
  session: number;
  news: NewsItem | null;
}

function dayOf(seed: number, stock: Stock, date: string): Day {
  const fund = stock.sector === 'ETF';
  const market = 0.0004 + 0.008 * normal(`${seed}|market|${date}`);
  const swing = stock.swing / 100;
  let total: number;
  if (stock.symbol === BENCHMARK) total = market;
  else {
    const shared = fund ? 0.85 : 0.45;
    const beta = Math.min(2.2, 0.35 + swing * 32);
    const sector = 0.006 * normal(`${seed}|${stock.sector}|${date}`);
    const own = swing * (1 - shared * 0.6) * normal(`${seed}|${stock.symbol}|${date}`);
    total = beta * market + (fund ? 0 : sector) + own;
  }

  let news: NewsItem | null = null;
  if (
    stock.symbol !== BENCHMARK &&
    uniform(`${seed}|news|${stock.symbol}|${date}`) < DAILY_NEWS_CHANCE
  ) {
    const good = uniform(`${seed}|good|${stock.symbol}|${date}`) < 0.52;
    const size = swing * (2 + 3 * uniform(`${seed}|size|${stock.symbol}|${date}`));
    total += good ? size : -size;
    const book = good ? GOOD : BAD;
    const lines = fund ? book.fund : [...book.any, ...(book[stock.sector] ?? [])];
    const line = lines[hash(`${seed}|line|${stock.symbol}|${date}`) % lines.length]!;
    news = {
      date,
      symbol: stock.symbol,
      headline: line.replace('{n}', stock.name).replace('{s}', stock.symbol),
      good,
    };
  }
  const overnight = news ? 0.8 : 0.3;
  return { gap: total * overnight, session: total * (1 - overnight), news };
}

const round = (price: number): number => Math.max(0.01, Math.round(price * 100) / 100);

/** One seed's history, computed once per symbol and extended as time moves on. */
class SandboxPrices {
  private bars = new Map<string, Map<string, Bar>>();
  private reached = new Map<string, { date: string; close: number }>();

  constructor(private seed: number) {}

  bar(symbol: string, date: string): Bar | null {
    if (date < HISTORY_START || !isTradingDay(date)) return null;
    const stock = getStock(symbol);
    let days = this.bars.get(symbol);
    if (!days) this.bars.set(symbol, (days = new Map()));
    let { date: at, close } = this.reached.get(symbol) ?? {
      date: previousTradingDay(HISTORY_START),
      close: stock.price * (0.85 + 0.3 * uniform(`${this.seed}|start|${symbol}`)),
    };
    while (at < date) {
      at = nextTradingDay(at);
      const day = dayOf(this.seed, stock, at);
      const open = close * Math.exp(day.gap);
      const end = open * Math.exp(day.session);
      const spread = (stock.swing / 100) * 0.45;
      const up = spread * uniform(`${this.seed}|h|${symbol}|${at}`);
      const down = spread * uniform(`${this.seed}|l|${symbol}|${at}`);
      close = end;
      const bar = { o: round(open), c: round(end), h: 0, l: 0 };
      bar.h = round(Math.max(bar.o, bar.c) * (1 + up));
      bar.l = round(Math.min(bar.o, bar.c) * (1 - down));
      days.set(at, bar);
      this.reached.set(symbol, { date: at, close });
    }
    return days.get(date) ?? null;
  }
}

const cache = new Map<number, SandboxPrices>();
const MAX_CACHED_SEEDS = 40;

function pricesFor(seed: number): SandboxPrices {
  let prices = cache.get(seed);
  if (!prices) {
    if (cache.size >= MAX_CACHED_SEEDS) cache.delete(cache.keys().next().value!);
    cache.set(seed, (prices = new SandboxPrices(seed)));
  }
  return prices;
}

export function sandboxMarket(seed: number, now: number): Market {
  const prices = pricesFor(seed);
  const session = currentSession(now);
  return {
    now,
    bar: (symbol, date) => (date <= session ? prices.bar(symbol, date) : null),
    quote(symbol) {
      const today = prices.bar(symbol, session);
      const before = prices.bar(symbol, previousTradingDay(session));
      if (!today || !before) return null;
      const [start, end] = [openAt(session), closeAt(session)];
      const part = Math.min(1, Math.max(0, (now - start) / (end - start)));
      return {
        price: round(today.o + (today.c - today.o) * part),
        previousClose: before.c,
        at: Math.min(now, end),
      };
    },
  };
}

/** News from the most recent sessions, newest first. */
export function sandboxNews(seed: number, now: number, days = 5, symbols?: string[]): NewsItem[] {
  let date = currentSession(now);
  const stocks = symbols ? symbols.map(getStock) : STOCKS;
  const items: NewsItem[] = [];
  for (let i = 0; i < days; i++) {
    for (const stock of stocks) {
      const { news } = dayOf(seed, stock, date);
      if (news) items.push(news);
    }
    date = previousTradingDay(date);
  }
  return items;
}

/** Sandbox time rests at noon on a trading day, so orders fill at once. */
export const noon = (date: string): number => (openAt(date) + closeAt(date)) / 2;

export function sandboxAdvance(now: number, days: number): number {
  let date = currentSession(now);
  for (let i = 0; i < days; i++) date = nextTradingDay(date);
  return noon(date);
}

export const sandboxHistory = (now: number, days: number): string[] =>
  tradingDays(HISTORY_START, currentSession(now)).slice(-days);
