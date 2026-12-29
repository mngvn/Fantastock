import 'server-only';
import { randomInt } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { BADGES } from '@/game/learn/badges';
import { LESSONS } from '@/game/learn/lessons';
import { addDays, dateIn } from '@/game/market/calendar';
import type { Market } from '@/game/market/market';
import { sandboxAdvance, sandboxMarket } from '@/game/market/sandbox';
import { findStock } from '@/game/market/universe';
import {
  cancelOrder,
  newPortfolio,
  orderInputSchema,
  placeOrder,
  portfolioSchema,
  portfolioSymbols,
  settle,
  type Portfolio,
} from '@/game/practice/portfolio';
import { makeBoard, sandboxPriceHistory, type Board, type History } from './board';
import { db } from './db/client';
import { portfolios, users, type Progress } from './db/schema';
import { AppError } from './errors';
import { leagueFacts } from './leagues';
import { liveHistory, liveMarket, liveReady, refreshPrices } from './market-data';

export type Kind = Portfolio['market'];
export const kindSchema = z.enum(['live', 'sandbox']);

export const practiceCommandSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('order'), order: orderInputSchema }),
  z.object({ type: z.literal('cancel'), id: z.number().int() }),
  z.object({
    type: z.literal('forward'),
    days: z.union([z.literal(1), z.literal(5), z.literal(21)]),
  }),
  z.object({ type: z.literal('reset') }),
]);
export type PracticeCommand = z.infer<typeof practiceCommandSchema>;

export interface PracticeView {
  version: number;
  /** The seed is left out: with it, a browser could work out tomorrow's prices. */
  portfolio: Omit<Portfolio, 'sandbox'>;
  board: Board;
}

const SAVE_ATTEMPTS = 6;

async function marketOf(p: Portfolio, now: number, extra: string[] = []): Promise<Market> {
  if (p.sandbox) return sandboxMarket(p.sandbox.seed, p.sandbox.now);
  const since = p.history.at(-1)?.date ?? dateIn(p.startedAt);
  // An order waiting since before the last recorded day still needs that day's prices.
  const oldest = Math.min(...p.orders.map((o) => o.placedAt), Date.parse(since));
  return liveMarket(now, [...portfolioSymbols(p), ...extra], addDays(dateIn(oldest), -5));
}

async function fresh(kind: Kind, now: number): Promise<Portfolio> {
  const cursor = kind === 'live' ? ((await liveMarket(now, [], '')).splits?.at(-1)?.id ?? 0) : 0;
  return newPortfolio(kind, now, randomInt(2 ** 31), cursor);
}

async function change(
  userId: string,
  kind: Kind,
  apply: (p: Portfolio, now: number) => Promise<Portfolio>,
): Promise<{ portfolio: Portfolio; version: number }> {
  if (kind === 'live') {
    await refreshPrices();
    if (!(await liveReady()))
      throw new AppError(409, 'Live prices are not set up yet. The sandbox works without them.');
  }
  const database = await db();
  const mine = and(eq(portfolios.userId, userId), eq(portfolios.market, kind));
  for (let attempt = 0; attempt < SAVE_ATTEMPTS; attempt++) {
    const now = Date.now();
    const [row] = await database.select().from(portfolios).where(mine);
    if (!row) {
      const state = await fresh(kind, now);
      await database
        .insert(portfolios)
        .values({ userId, market: kind, state })
        .onConflictDoNothing();
      continue;
    }
    const before = portfolioSchema.parse(row.state);
    const settled = settle(before, await marketOf(before, now));
    const state = await apply(settled, now);
    if (JSON.stringify(state) === JSON.stringify(before))
      return { portfolio: state, version: row.version };
    const saved = await database
      .update(portfolios)
      .set({ state, version: row.version + 1 })
      .where(and(mine, eq(portfolios.version, row.version)))
      .returning({ version: portfolios.version });
    if (saved[0]) return { portfolio: state, version: saved[0].version };
  }
  throw new AppError(409, 'Your portfolio is busy. Please try again.');
}

async function toView(portfolio: Portfolio, version: number): Promise<PracticeView> {
  const { sandbox, ...rest } = portfolio;
  const market = await marketOf(portfolio, Date.now());
  return { version, portfolio: rest, board: await makeBoard(market, sandbox?.seed ?? null) };
}

export async function getPractice(userId: string, kind: Kind): Promise<PracticeView> {
  const { portfolio, version } = await change(userId, kind, (p) => Promise.resolve(p));
  return toView(portfolio, version);
}

export async function practiceCommand(
  userId: string,
  kind: Kind,
  cmd: PracticeCommand,
): Promise<PracticeView> {
  const { portfolio, version } = await change(userId, kind, async (p, now) => {
    switch (cmd.type) {
      case 'order':
        return placeOrder(p, cmd.order, await marketOf(p, now, [cmd.order.symbol]));
      case 'cancel':
        return cancelOrder(p, cmd.id);
      case 'reset':
        return fresh(kind, now);
      case 'forward': {
        if (!p.sandbox) throw new AppError(422, 'Only the sandbox can skip ahead.');
        const next = {
          ...p,
          sandbox: { ...p.sandbox, now: sandboxAdvance(p.sandbox.now, cmd.days) },
        };
        return settle(next, await marketOf(next, now));
      }
    }
  });
  await updateBadges(userId);
  return toView(portfolio, version);
}

export async function practiceHistory(
  userId: string,
  kind: Kind,
  symbol: string,
): Promise<History> {
  if (!findStock(symbol)) throw new AppError(404, 'That stock is not available here.');
  if (kind === 'live') return liveHistory(symbol, addDays(dateIn(Date.now()), -365));
  const { portfolio } = await change(userId, kind, (p) => Promise.resolve(p));
  return sandboxPriceHistory(await marketOf(portfolio, 0), symbol);
}

// ------------------------------------------------------------------ lessons and badges

/** Award anything newly earned. Badges are kept even if what earned them is later reset. */
export async function updateBadges(userId: string, lesson?: string): Promise<Progress> {
  const database = await db();
  const [rows, facts] = await Promise.all([
    database.select().from(portfolios).where(eq(portfolios.userId, userId)),
    leagueFacts(userId),
  ]);
  return database.transaction(async (tx) => {
    const [user] = await tx.select().from(users).where(eq(users.id, userId)).for('update');
    if (!user) throw new AppError(401, 'Choose a name first.');
    const { lessons, badges } = user.progress;
    const done = lesson && !lessons.includes(lesson) ? [...lessons, lesson] : lessons;
    const all = {
      ...facts,
      lessons: done,
      portfolios: rows.map((r) => portfolioSchema.parse(r.state)),
    };
    const earned = { ...badges };
    for (const badge of BADGES)
      if (!(badge.id in earned) && badge.earned(all)) earned[badge.id] = Date.now();
    const progress = { lessons: done, badges: earned };
    const same = done === lessons && Object.keys(earned).length === Object.keys(badges).length;
    if (!same) await tx.update(users).set({ progress }).where(eq(users.id, userId));
    return progress;
  });
}

export async function finishLesson(userId: string, id: string, answer: number): Promise<Progress> {
  const lesson = LESSONS.find((l) => l.id === id);
  if (!lesson) throw new AppError(404, 'That lesson does not exist.');
  if (answer !== lesson.answer) throw new AppError(422, 'Not quite. Have another look.');
  return updateBadges(userId, id);
}
