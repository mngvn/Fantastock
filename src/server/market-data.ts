import 'server-only';
import { and, asc, eq, gte, inArray, lt, sql } from 'drizzle-orm';
import {
  addDays,
  currentSession,
  isOpen,
  lastClosedDay,
  previousTradingDay,
} from '@/game/market/calendar';
import type { Bar, Market, Quote } from '@/game/market/market';
import { STOCKS } from '@/game/market/universe';
import { fetchBars, fetchQuotes, hasLivePrices } from './alpaca';
import { db, type Db } from './db/client';
import { dailyBars, marketSync, quotes, splits } from './db/schema';

/**
 * Real prices. Everyone shares one copy in the database, refreshed at most once a minute
 * however many people are watching. If the provider is down, the last known prices stay, with
 * the time they were true.
 */
const OPEN_TTL_MS = 60_000;
const CLOSED_TTL_MS = 30 * 60_000;
const DAYS_RETRY_MS = 5 * 60_000;
const FIRST_LOAD_DAYS = 380;
const OVERLAP_DAYS = 14;
const FINAL_AFTER_MS = 20 * 60_000;
/** A stock that has not traded for this long is treated as gone. */
const FORGET_MS = 10 * 86_400_000;
const INSERT_ROWS = 2_000;

const ALL = STOCKS.map((s) => s.symbol);

/** True for exactly one caller per period, even across servers. */
async function claim(key: string, ttl: number, now: number): Promise<boolean> {
  const rows = await (
    await db()
  )
    .insert(marketSync)
    .values({ key, at: now })
    .onConflictDoUpdate({
      target: marketSync.key,
      set: { at: now },
      setWhere: lt(marketSync.at, now - ttl + 1),
    })
    .returning({ key: marketSync.key });
  return rows.length > 0;
}

type Row = { symbol: string; date: string; bar: Bar };

async function storeBars(database: Pick<Db, 'insert'>, rows: Row[], final: boolean): Promise<void> {
  for (let i = 0; i < rows.length; i += INSERT_ROWS) {
    await database
      .insert(dailyBars)
      .values(
        rows.slice(i, i + INSERT_ROWS).map(({ symbol, date, bar }) => ({
          symbol,
          date,
          ...bar,
          final,
        })),
      )
      .onConflictDoUpdate({
        target: [dailyBars.symbol, dailyBars.date],
        set: {
          o: sql`excluded.o`,
          h: sql`excluded.h`,
          l: sql`excluded.l`,
          c: sql`excluded.c`,
          final: sql`excluded.final`,
        },
        // The live feed sees only some trades. It never replaces a day's official numbers.
        setWhere: final ? undefined : eq(dailyBars.final, false),
      });
  }
}

/** How far a stored price is from the same day's price now, if that can only be a split. */
export function splitRatio(before: number, after: number): number | null {
  const ratio = before / after;
  if (ratio > 0.87 && ratio < 1.15) return null;
  const whole = ratio > 1 ? Math.round(ratio) : 1 / Math.round(1 / ratio);
  // Snap to the exact ratio when it is one. 3-for-2 and similar are left as measured.
  return Math.abs(ratio / whole - 1) < 0.02 ? whole : ratio;
}

/**
 * Fetch official days and store them. When a day we already have comes back at a very
 * different price, the stock has split: older days are rescaled and the split is recorded.
 * The lock matters: two refreshes noticing the same split must not both apply it.
 */
async function resync(symbols: string[], from: string, to: string): Promise<void> {
  const rows = await fetchBars(symbols, from, to);
  if (rows.length === 0) return;
  const fresh = new Map(rows.map((r) => [`${r.symbol}|${r.date}`, r.bar]));
  await (
    await db()
  ).transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('daily_bars'))`);
    const known = await tx
      .select()
      .from(dailyBars)
      .where(
        and(
          inArray(dailyBars.symbol, symbols),
          gte(dailyBars.date, from),
          eq(dailyBars.final, true),
        ),
      );
    const found = new Map<string, number>();
    for (const old of known) {
      const now = fresh.get(`${old.symbol}|${old.date}`);
      const ratio = now ? splitRatio(old.c, now.c) : null;
      if (ratio !== null) found.set(old.symbol, ratio);
    }
    for (const [symbol, ratio] of found) {
      await tx.insert(splits).values({ symbol, ratio });
      await tx
        .update(dailyBars)
        .set({
          o: sql`${dailyBars.o} / ${ratio}`,
          h: sql`${dailyBars.h} / ${ratio}`,
          l: sql`${dailyBars.l} / ${ratio}`,
          c: sql`${dailyBars.c} / ${ratio}`,
        })
        .where(eq(dailyBars.symbol, symbol));
    }
    await storeBars(tx, rows, true);
  });
}

/** Load every finished day we do not have yet. */
export async function syncDays(now = Date.now()): Promise<void> {
  if (!hasLivePrices()) return;
  const target = lastClosedDay(now - FINAL_AFTER_MS);
  const database = await db();
  const [state] = await database.select().from(marketSync).where(eq(marketSync.key, 'days'));
  if (state?.value === target || !(await claim('days', DAYS_RETRY_MS, now))) return;
  const from = state?.value
    ? addDays(state.value, -OVERLAP_DAYS)
    : addDays(target, -FIRST_LOAD_DAYS);
  await resync(ALL, from, target);
  await database.update(marketSync).set({ value: target }).where(eq(marketSync.key, 'days'));
}

const checkedForSplit = new Set<string>();

export async function refreshQuotes(now = Date.now()): Promise<void> {
  if (!hasLivePrices()) return;
  if (!(await claim('quotes', isOpen(now) ? OPEN_TTL_MS : CLOSED_TTL_MS, now))) return;
  const database = await db();
  const session = currentSession(now);
  const before = previousTradingDay(session);
  const load = async () =>
    new Map(
      (
        await database
          .select({ symbol: dailyBars.symbol, c: dailyBars.c })
          .from(dailyBars)
          .where(eq(dailyBars.date, before))
      ).map((r) => [r.symbol, r.c]),
    );

  const [fresh, stored] = await Promise.all([fetchQuotes(ALL), load()]);
  let closes = stored;
  // A price that halved overnight is more likely a split than a crash. Ask before believing it.
  const suspects = fresh.filter((q) => {
    const close = closes.get(q.symbol) ?? q.previousClose;
    const jump = q.price / close;
    return (jump < 0.7 || jump > 1.45) && !checkedForSplit.has(`${q.symbol}|${session}`);
  });
  if (suspects.length > 0) {
    await resync(
      suspects.map((q) => q.symbol),
      addDays(before, -OVERLAP_DAYS),
      before,
    );
    for (const q of suspects) checkedForSplit.add(`${q.symbol}|${session}`);
    closes = await load();
  }

  const rows = fresh.map((q) => ({
    symbol: q.symbol,
    price: q.price,
    at: q.at,
    previousClose: closes.get(q.symbol) ?? q.previousClose,
  }));
  if (rows.length > 0) {
    await database
      .insert(quotes)
      .values(rows)
      .onConflictDoUpdate({
        target: quotes.symbol,
        set: {
          price: sql`excluded.price`,
          at: sql`excluded.at`,
          previousClose: sql`excluded.previous_close`,
        },
      });
  }
  await storeBars(
    database,
    fresh.flatMap((q) => (q.today ? [{ symbol: q.symbol, ...q.today }] : [])),
    false,
  );
}

/** Bring prices up to date, but never fail a page because the provider is having a bad day. */
export async function refreshPrices(now = Date.now()): Promise<void> {
  const results = await Promise.allSettled([refreshQuotes(now), syncDays(now)]);
  for (const r of results)
    if (r.status === 'rejected') console.error('Price refresh failed', r.reason);
}

/** Load what the rules need into memory, so that they can stay free of the database. */
export async function liveMarket(now: number, symbols: string[], since: string): Promise<Market> {
  const database = await db();
  const [prices, days, changes] = await Promise.all([
    database.select().from(quotes),
    symbols.length === 0
      ? []
      : database
          .select()
          .from(dailyBars)
          .where(and(inArray(dailyBars.symbol, symbols), gte(dailyBars.date, since))),
    database.select().from(splits).orderBy(asc(splits.id)),
  ]);
  const quote = new Map<string, Quote>(
    prices.filter((q) => now - q.at < FORGET_MS).map((q) => [q.symbol, q]),
  );
  const bars = new Map(days.map((b) => [`${b.symbol}|${b.date}`, b]));
  return {
    now,
    quote: (symbol) => quote.get(symbol) ?? null,
    bar: (symbol, date) => bars.get(`${symbol}|${date}`) ?? null,
    splits: changes,
  };
}

export async function liveHistory(
  symbol: string,
  from: string,
): Promise<{ date: string; close: number }[]> {
  return (await db())
    .select({ date: dailyBars.date, close: dailyBars.c })
    .from(dailyBars)
    .where(and(eq(dailyBars.symbol, symbol), gte(dailyBars.date, from)))
    .orderBy(asc(dailyBars.date));
}

/** Closing prices of every stock on one day, for "past week" columns. */
export async function closesOn(date: string): Promise<Map<string, number>> {
  const rows = await (
    await db()
  )
    .select({ symbol: dailyBars.symbol, c: dailyBars.c })
    .from(dailyBars)
    .where(eq(dailyBars.date, date));
  return new Map(rows.map((r) => [r.symbol, r.c]));
}

/** Live games open once there are prices to play with. */
export async function liveReady(): Promise<boolean> {
  if (!hasLivePrices()) return false;
  const rows = await (await db()).select({ symbol: quotes.symbol }).from(quotes).limit(1);
  return rows.length > 0;
}
