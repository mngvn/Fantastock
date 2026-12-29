import 'server-only';
import { z } from 'zod';
import { closeAt, dateIn } from '@/game/market/calendar';
import type { Bar } from '@/game/market/market';
import { env } from './env';

/** The only file that talks to the price provider. Swap it to use another one. */
const BASE = 'https://data.alpaca.markets/v2/stocks';
const CHUNK = 100;
const PAGE = 10_000;
/** The free plan may read the full market feed only once it is 15 minutes old. */
const DELAY_MS = 16 * 60_000;

const bar = z.object({
  t: z.string(),
  o: z.number().positive(),
  h: z.number().positive(),
  l: z.number().positive(),
  c: z.number().positive(),
});
const snapshots = z.record(
  z.string(),
  z
    .object({
      latestTrade: z.object({ t: z.string(), p: z.number().positive() }).nullish(),
      dailyBar: bar.nullish(),
      prevDailyBar: bar.nullish(),
    })
    .nullable()
    .catch(null),
);
const barPage = z.object({
  bars: z.record(z.string(), z.array(bar)).nullable(),
  next_page_token: z.string().nullish(),
});

export interface LiveQuote {
  symbol: string;
  price: number;
  at: number;
  previousClose: number;
  today: { date: string; bar: Bar } | null;
}

export const hasLivePrices = (): boolean => Boolean(env().ALPACA_KEY_ID && env().ALPACA_SECRET_KEY);

async function get<T>(path: string, query: Record<string, string>, schema: z.ZodType<T>) {
  const { ALPACA_KEY_ID, ALPACA_SECRET_KEY } = env();
  const response = await fetch(`${BASE}/${path}?${new URLSearchParams(query).toString()}`, {
    headers: {
      'APCA-API-KEY-ID': ALPACA_KEY_ID!,
      'APCA-API-SECRET-KEY': ALPACA_SECRET_KEY!,
    },
    signal: AbortSignal.timeout(15_000),
    cache: 'no-store',
  });
  if (!response.ok) throw new Error(`Price provider answered ${response.status} for ${path}`);
  return schema.parse(await response.json());
}

const toBar = ({ o, h, l, c }: z.infer<typeof bar>): Bar => ({ o, h, l, c });

function chunks(symbols: string[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < symbols.length; i += CHUNK) out.push(symbols.slice(i, i + CHUNK).join(','));
  return out;
}

export async function fetchQuotes(symbols: string[]): Promise<LiveQuote[]> {
  const pages = await Promise.all(
    chunks(symbols).map((list) => get('snapshots', { symbols: list, feed: 'iex' }, snapshots)),
  );
  return pages.flatMap((page) =>
    Object.entries(page).flatMap(([symbol, s]) => {
      if (!s?.latestTrade || !s.prevDailyBar) return [];
      return [
        {
          symbol,
          price: s.latestTrade.p,
          at: Date.parse(s.latestTrade.t),
          previousClose: s.prevDailyBar.c,
          today: s.dailyBar
            ? { date: dateIn(Date.parse(s.dailyBar.t)), bar: toBar(s.dailyBar) }
            : null,
        },
      ];
    }),
  );
}

/** Finished days from the full market, adjusted for splits. */
export async function fetchBars(
  symbols: string[],
  from: string,
  to: string,
): Promise<{ symbol: string; date: string; bar: Bar }[]> {
  const end = Math.min(closeAt(to) + 3_600_000, Date.now() - DELAY_MS);
  const out: { symbol: string; date: string; bar: Bar }[] = [];
  for (const list of chunks(symbols)) {
    let token: string | null | undefined;
    do {
      const page: z.infer<typeof barPage> = await get(
        'bars',
        {
          symbols: list,
          timeframe: '1Day',
          start: from,
          end: new Date(end).toISOString(),
          adjustment: 'split',
          feed: 'sip',
          limit: String(PAGE),
          ...(token ? { page_token: token } : {}),
        },
        barPage,
      );
      for (const [symbol, bars] of Object.entries(page.bars ?? {}))
        for (const b of bars) {
          const date = dateIn(Date.parse(b.t));
          if (date <= to) out.push({ symbol, date, bar: toBar(b) });
        }
      token = page.next_page_token;
    } while (token);
  }
  return out;
}
