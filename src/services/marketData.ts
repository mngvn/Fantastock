import type { Quote, QuoteMap } from '../types';
import { STOCK_BY_SYMBOL } from '../data/stocks';

const API_KEY = import.meta.env.VITE_FINNHUB_API_KEY as string | undefined;
const FINNHUB_URL = 'https://finnhub.io/api/v1/quote';

/** Whether a real market-data provider is configured. */
export const usingRealData = Boolean(API_KEY);

// Cache quotes briefly so rapid re-renders / repeated lookups don't hammer the
// API (the Finnhub free tier is rate-limited).
const CACHE_MS = 30_000;
const cache = new Map<string, { quote: Quote; at: number }>();

/** Round to cents. */
function money(n: number): number {
  return Math.round(n * 100) / 100;
}

function makeQuote(symbol: string, price: number, previousClose: number, simulated: boolean): Quote {
  const change = price - previousClose;
  const changePercent = previousClose === 0 ? 0 : (change / previousClose) * 100;
  return {
    symbol,
    price: money(price),
    previousClose: money(previousClose),
    change: money(change),
    changePercent: Math.round(changePercent * 100) / 100,
    simulated,
  };
}

// ---------------------------------------------------------------------------
// Simulated market
// ---------------------------------------------------------------------------

/** Stable 32-bit-ish hash of a string, mapped to a [0, 2π) phase. */
function seedFromSymbol(symbol: string): number {
  let h = 0;
  for (let i = 0; i < symbol.length; i++) {
    h = (h * 31 + symbol.charCodeAt(i)) % 100000;
  }
  return (h / 100000) * Math.PI * 2;
}

/**
 * Deterministic smooth price for a symbol at a given time (in days). Combining
 * a few sine waves of different periods produces a believable, continuously
 * drifting price so "checking back later" reliably shows movement.
 */
function simulatedPriceAt(symbol: string, base: number, days: number): number {
  const seed = seedFromSymbol(symbol);
  const drift =
    0.12 * Math.sin(days / 3.1 + seed) +
    0.06 * Math.sin(days / 0.83 + seed * 2.0) +
    0.03 * Math.sin(days * 4.7 + seed * 3.0);
  return Math.max(0.5, base * (1 + drift));
}

function simulatedQuote(symbol: string): Quote {
  const stock = STOCK_BY_SYMBOL[symbol];
  const base = stock?.basePrice ?? 100;
  const nowDays = Date.now() / 86_400_000;
  const price = simulatedPriceAt(symbol, base, nowDays);
  const previousClose = simulatedPriceAt(symbol, base, nowDays - 1);
  return makeQuote(symbol, price, previousClose, true);
}

// ---------------------------------------------------------------------------
// Real market data (Finnhub)
// ---------------------------------------------------------------------------

interface FinnhubQuote {
  c: number; // current price
  pc: number; // previous close
}

async function fetchRealQuote(symbol: string): Promise<Quote | null> {
  // Finnhub expects "BRK.B" style symbols as "BRK.B"; it largely matches ours.
  const url = `${FINNHUB_URL}?symbol=${encodeURIComponent(symbol)}&token=${API_KEY}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Finnhub responded ${res.status}`);
  const data = (await res.json()) as FinnhubQuote;
  // Finnhub returns zeros for unknown symbols / closed-data states.
  if (!data || !data.c || !data.pc) return null;
  return makeQuote(symbol, data.c, data.pc, false);
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Fetch quotes for a set of symbols. Uses the real provider when configured,
 * otherwise falls back to the simulated market. Any per-symbol failure also
 * falls back to a simulated quote so the UI never breaks.
 */
export async function getQuotes(symbols: string[]): Promise<QuoteMap> {
  const unique = Array.from(new Set(symbols));
  const now = Date.now();
  const result: QuoteMap = {};
  const toFetch: string[] = [];

  for (const symbol of unique) {
    const cached = cache.get(symbol);
    if (cached && now - cached.at < CACHE_MS) {
      result[symbol] = cached.quote;
    } else {
      toFetch.push(symbol);
    }
  }

  await Promise.all(
    toFetch.map(async (symbol) => {
      let quote: Quote;
      if (API_KEY) {
        try {
          quote = (await fetchRealQuote(symbol)) ?? simulatedQuote(symbol);
        } catch {
          quote = simulatedQuote(symbol);
        }
      } else {
        quote = simulatedQuote(symbol);
      }
      cache.set(symbol, { quote, at: Date.now() });
      result[symbol] = quote;
    }),
  );

  return result;
}

/** Fetch a single quote. */
export async function getQuote(symbol: string): Promise<Quote> {
  const map = await getQuotes([symbol]);
  return map[symbol];
}
