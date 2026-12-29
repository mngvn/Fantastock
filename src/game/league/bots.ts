import { currentSession, previousTradingDay } from '../market/calendar';
import { percentChange, type Market } from '../market/market';
import { SECTORS, STOCKS, type Stock } from '../market/universe';
import { LONGS, type Lineup } from './state';

/** Computer-run teams fill empty seats, and the same judgement makes automatic picks. */
export const BOT_TEAMS = [
  { name: 'Index Huggers', manager: 'Passive Pete' },
  { name: 'Diamond Hands', manager: 'Hodl Hannah' },
  { name: 'Bear Necessities', manager: 'Grizzled Greta' },
  { name: 'Margin Callers', manager: 'Leveraged Lou' },
  { name: 'The Dividends', manager: 'Coupon Carl' },
  { name: 'Dead Cat Bouncers', manager: 'Dip Dana' },
  { name: 'Golden Crosses', manager: 'Chartist Chen' },
  { name: 'Quiet Period', manager: 'Compliance Kim' },
  { name: 'Stop Losses', manager: 'Careful Cole' },
  { name: 'Moon Mission', manager: 'Rocket Rae' },
  { name: 'Short Squeeze', manager: 'Contrarian Cy' },
] as const;

/**
 * The standard draft ranking. Big names first, nudged towards stocks that move enough to win
 * a week, with sectors mixed so automatic teams are not all software companies.
 */
export const RANKED: Stock[] = (() => {
  const place = new Map<string, number>();
  for (const sector of SECTORS)
    STOCKS.filter((s) => s.sector === sector).forEach((s, i) => place.set(s.symbol, i));
  const cost = (s: Stock): number =>
    place.get(s.symbol)! - 5 * Math.min(3, s.swing) + (s.sector === 'ETF' ? 14 : 0);
  return [...STOCKS].sort((a, b) => cost(a) - cost(b) || (a.symbol < b.symbol ? -1 : 1));
})();
const RANK = new Map(RANKED.map((s, i) => [s.symbol, i]));

/** Trade value: early picks are worth much more than late ones. */
const value = (symbol: string): number => 100 * Math.exp(-(RANK.get(symbol) ?? 300) / 60);

export const fairForBot = (gets: string[], gives: string[]): boolean => {
  const worth = (list: string[]) => list.reduce((sum, s) => sum + value(s), 0);
  return worth(gets) >= worth(gives) * 1.02;
};

/** Best available, avoiding a fourth pick from one sector. */
export function autoPick(
  taken: Set<string>,
  roster: string[],
  queue: string[],
  luck: number,
): string {
  const wanted = queue.find((s) => !taken.has(s));
  if (wanted) return wanted;
  const owned = new Map<string, number>();
  for (const s of STOCKS)
    if (roster.includes(s.symbol)) owned.set(s.sector, (owned.get(s.sector) ?? 0) + 1);
  const open = RANKED.filter((s) => !taken.has(s.symbol));
  const suitable = open.filter((s) => (owned.get(s.sector) ?? 0) < 3);
  const choices = (suitable.length > 0 ? suitable : open).slice(0, 5);
  // Squaring favours the top of the list while keeping drafts from being identical.
  return choices[Math.floor(luck * luck * choices.length)]!.symbol;
}

/** Recent form in percent, or nothing when prices are not loaded. */
function form(symbol: string, market: Market): number {
  const now = market.quote(symbol)?.price;
  let date = currentSession(market.now);
  for (let i = 0; i < 5; i++) date = previousTradingDay(date);
  const then = market.bar(symbol, date)?.c;
  return now && then ? percentChange(then, now) : 0;
}

/** Ride what is rising, short what is falling. Also completes a lineup left unfinished. */
export function autoLineup(roster: string[], market: Market, keep?: Lineup): Lineup {
  const ranked = roster
    .map((symbol) => ({ symbol, form: form(symbol, market) }))
    .sort((a, b) => b.form - a.form || RANK.get(a.symbol)! - RANK.get(b.symbol)!)
    .map((r) => r.symbol);
  const own = new Set(roster);
  const longs = (keep?.longs ?? []).filter((s) => own.has(s)).slice(0, LONGS);
  let short = keep?.short && own.has(keep.short) ? keep.short : null;
  short ??= ranked.findLast((s) => !longs.includes(s)) ?? null;
  for (const symbol of ranked) {
    if (longs.length >= LONGS) break;
    if (symbol !== short && !longs.includes(symbol)) longs.push(symbol);
  }
  const captain = keep?.captain && longs.includes(keep.captain) ? keep.captain : longs[0]!;
  return { longs, captain, short };
}
