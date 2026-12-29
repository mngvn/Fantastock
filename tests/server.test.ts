import { and, eq } from 'drizzle-orm';
import { NextRequest } from 'next/server';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET as tick } from '@/app/api/cron/tick/route';
import type { LeagueSettings } from '@/game/league/state';
import {
  closeAt,
  isTradingDay,
  openAt,
  previousTradingDay,
  tradingDays,
} from '@/game/market/calendar';
import { STOCKS } from '@/game/market/universe';
import type { User } from '@/server/auth';
import { sign, unsign } from '@/server/crypto';
import { db } from '@/server/db/client';
import { dailyBars, leagues, quotes, splits, users } from '@/server/db/schema';
import {
  command,
  createLeague,
  deleteLeague,
  getBoard,
  getHistory,
  getSnapshot,
  join,
  listLeagues,
} from '@/server/leagues';
import { liveMarket, refreshPrices, splitRatio } from '@/server/market-data';
import {
  deliver,
  listNotifications,
  markRead,
  subscriptionSchema,
  unreadCount,
} from '@/server/notify';
import { finishLesson, getPractice, practiceCommand } from '@/server/practice';
import { rateLimit } from '@/server/rate-limit';

const user = (n: number): User => ({
  id: `00000000-0000-4000-8000-00000000000${n}`,
  name: `Player ${n}`,
  guest: true,
});
const [host, friend, stranger] = [user(1), user(2), user(3)] as [User, User, User];
const settings: LeagueSettings = {
  name: 'Office',
  market: 'sandbox',
  weeks: 4,
  playoffTeams: 2,
  pickSeconds: 20,
};

/** A stand-in for the price provider, with a clock and prices the tests control. */
const provider = {
  calls: 0,
  down: false,
  price: {} as Record<string, number>,
  /** Prices of finished days, already adjusted for splits as the real provider does. */
  close: {} as Record<string, number>,
  missing: new Set<string>(),
};
const base = (symbol: string) => 50 + symbol.charCodeAt(0);

function fakeFetch(input: string | URL | Request): Promise<Response> {
  provider.calls++;
  const url = new URL(input instanceof Request ? input.url : input);
  if (provider.down) return Promise.resolve(new Response('no', { status: 503 }));
  const now = Date.now();
  const symbols = url.searchParams.get('symbols')!.split(',');
  const known = symbols.filter((s) => !provider.missing.has(s));
  const today = new Date(now).toISOString().slice(0, 10);
  if (url.pathname.endsWith('/snapshots')) {
    const day = isTradingDay(today) ? today : previousTradingDay(today);
    const bar = (s: string, date: string, c: number) => ({
      t: new Date(openAt(date) - 5.5 * 3_600_000).toISOString(),
      o: provider.close[s] ?? base(s),
      h: c * 1.02,
      l: c * 0.98,
      c,
    });
    return Promise.resolve(
      Response.json(
        Object.fromEntries(
          known.map((s) => {
            const p = provider.price[s] ?? base(s);
            return [
              s,
              {
                latestTrade: { t: new Date(now).toISOString(), p },
                dailyBar: bar(s, day, p),
                prevDailyBar: bar(s, previousTradingDay(day), base(s)),
              },
            ];
          }),
        ),
      ),
    );
  }
  const dates = tradingDays(
    url.searchParams.get('start')!,
    url.searchParams.get('end')!.slice(0, 10),
  );
  return Promise.resolve(
    Response.json({
      bars: Object.fromEntries(
        known.map((s) => {
          const c = provider.close[s] ?? base(s);
          return [
            s,
            dates.map((d) => ({
              t: new Date(openAt(d) - 5.5 * 3_600_000).toISOString(),
              o: c,
              h: c * 1.01,
              l: c * 0.99,
              c,
            })),
          ];
        }),
      ),
      next_page_token: null,
    }),
  );
}

const at = (ms: number) => vi.setSystemTime(ms);

beforeAll(async () => {
  vi.stubEnv('LOCAL_DATA_DIR', 'memory');
  vi.stubEnv('ALPACA_KEY_ID', 'id');
  vi.stubEnv('ALPACA_SECRET_KEY', 'secret');
  vi.stubEnv('CRON_SECRET', 'tick-tock');
  await (
    await db()
  )
    .insert(users)
    .values([host, friend, stranger].map(({ id, name }) => ({ id, name })));
});

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  at(openAt('2026-06-02') + 3_600_000);
  vi.stubGlobal('fetch', vi.fn(fakeFetch));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('basics', () => {
  it('signs guest cookies', () => {
    expect(unsign(sign('abc'))).toBe('abc');
    expect(unsign(`abd.${sign('abc').split('.')[1]}`)).toBeNull();
    expect(unsign('abc')).toBeNull();
  });

  it('limits request rates per window', async () => {
    const now = 1_800_000_000_000;
    for (let i = 0; i < 3; i++) await rateLimit('t', 3, now);
    await expect(rateLimit('t', 3, now)).rejects.toThrow(/Slow down/);
    await expect(rateLimit('t', 3, now + 60_000)).resolves.toBeUndefined();
  });

  it('only pushes to real push services', () => {
    const keys = { p256dh: 'a', auth: 'b' };
    const ok = (endpoint: string) => subscriptionSchema.safeParse({ endpoint, keys }).success;
    expect(ok('https://fcm.googleapis.com/fcm/send/abc')).toBe(true);
    expect(ok('https://web.push.apple.com/abc')).toBe(true);
    expect(ok('https://169.254.169.254/latest')).toBe(false);
    expect(ok('https://fcm.googleapis.com.evil.test/x')).toBe(false);
    expect(ok('https://evilpush.apple.com.test/x')).toBe(false);
    expect(ok('http://fcm.googleapis.com/x')).toBe(false);
  });
});

describe('sandbox league', () => {
  it('drafts, plays a week and survives simultaneous moves', async () => {
    const id = await createLeague(host, settings);
    const { code } = (await getSnapshot(id, host.id))!;
    expect(await join(friend, code.toLowerCase())).toBe(id);
    await expect(join(friend, 'NOPE99')).rejects.toThrow(/No league/);
    await command(id, host, { type: 'setAutopilot', on: true });
    await command(id, friend, { type: 'setAutopilot', on: true });
    const started = await command(id, host, { type: 'startDraft' });
    expect(started.view.phase).toBe('draft');
    expect(await getSnapshot(id, host.id, started.version)).toBeNull();

    // Nobody sends a command; asking for the latest state is enough to move the draft on.
    at(Date.now() + 3_600_000);
    const drafted = (await getSnapshot(id, friend.id, started.version))!;
    expect(drafted.view.phase).toBe('season');
    expect(drafted.view.draft!.picks).toHaveLength(36);

    await Promise.all([
      command(id, host, { type: 'say', text: 'one' }),
      command(id, friend, { type: 'say', text: 'two' }),
    ]);
    const chat = (await getSnapshot(id, host.id))!.view.feed.filter((f) => f.kind === 'chat');
    expect(chat.map((c) => c.text).sort()).toEqual(['one', 'two']);

    await command(id, host, { type: 'fastForward', to: 'day' });
    const board = await getBoard(id, friend.id);
    expect(Object.keys(board.scores)).toHaveLength(4);
    expect(Object.keys(board.quotes)).toHaveLength(STOCKS.length);
    expect((await getHistory(id, host.id, 'AAPL')).length).toBeGreaterThan(100);
    const next = await command(id, host, { type: 'fastForward', to: 'week' });
    expect(next.view.recaps).toHaveLength(1);
    expect((await listLeagues(friend.id))[0]).toMatchObject({
      place: expect.any(Number) as number,
    });
    const notes = await listNotifications(friend.id);
    expect(notes.some((n) => n.kind === 'result')).toBe(true);
    expect(await unreadCount(friend.id)).toBe(notes.length);
    await markRead(friend.id);
    expect(await unreadCount(friend.id)).toBe(0);
  });

  it('keeps outsiders out', async () => {
    const id = await createLeague(host, settings);
    const gone = /no longer exists/;
    await expect(getSnapshot(id, stranger.id)).rejects.toThrow(gone);
    await expect(getBoard(id, stranger.id)).rejects.toThrow(gone);
    await expect(getHistory(id, stranger.id, 'AAPL')).rejects.toThrow(gone);
    await expect(command(id, stranger, { type: 'say', text: 'hi' })).rejects.toThrow(gone);
    await expect(deleteLeague(id, stranger)).rejects.toThrow(/Only the commissioner/);
    await deliver(id, 'x', [{ to: [host.id], kind: 'trade', text: 'hello' }]);
    await deleteLeague(id, host);
    await expect(getSnapshot(id, host.id)).rejects.toThrow(gone);
  });
});

describe('live prices', () => {
  it('recognises splits', () => {
    expect(splitRatio(1000, 100)).toBe(10);
    expect(splitRatio(1000, 99.4)).toBe(10);
    expect(splitRatio(10, 80)).toBe(1 / 8);
    expect(splitRatio(150, 100)).toBeCloseTo(1.5);
    expect(splitRatio(100, 101)).toBeNull();
  });

  it('asks the provider once a minute however many people are looking', async () => {
    await Promise.all(Array.from({ length: 8 }, () => refreshPrices()));
    const { calls } = provider;
    expect(calls).toBeLessThan(10);
    await refreshPrices();
    expect(provider.calls).toBe(calls);
    provider.price.AAPL = 120;
    at(Date.now() + 61_000);
    await refreshPrices();
    const market = await liveMarket(Date.now(), ['AAPL'], '2026-05-01');
    expect(market.quote('AAPL')!.price).toBe(120);
    expect(market.bar('AAPL', '2026-05-29')!.c).toBe(base('AAPL'));
    expect(market.bar('AAPL', '2026-06-02')!.c).toBe(120);
  });

  it('keeps the last known prices when the provider is down', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    provider.down = true;
    at(Date.now() + 7 * 60_000);
    await refreshPrices();
    provider.down = false;
    const market = await liveMarket(Date.now(), [], '');
    expect(market.quote('AAPL')!.price).toBe(120);
    expect(market.quote('AAPL')!.at).toBeLessThan(Date.now() - 4 * 60_000);
  });

  it('plays a live league from draft to a scored week, with a split in the middle', async () => {
    provider.missing.add('TSLA');
    await (await db()).delete(quotes).where(eq(quotes.symbol, 'TSLA'));
    const id = await createLeague(host, { ...settings, market: 'live' });
    await command(id, host, { type: 'setQueue', symbols: ['TSLA', 'NVDA', 'KO'] });
    await command(id, host, { type: 'setAutopilot', on: true });
    await command(id, host, { type: 'startDraft' });
    at(Date.now() + 3_600_000);
    const { view } = (await getSnapshot(id, host.id))!;
    const roster = view.rosters[host.id]!;
    expect(Object.values(view.rosters).flat()).not.toContain('TSLA');
    expect(roster).toContain('KO');
    expect(view.week).toMatchObject({ first: '2026-06-08', last: '2026-06-12' });
    const longs = ['KO', ...roster.filter((s) => s !== 'KO').slice(0, 4)];
    const short = roster.find((s) => !longs.includes(s))!;
    await command(id, host, { type: 'setLineup', longs, captain: longs[1]!, short });

    // The market opens with nobody watching. The schedule moves the league on.
    at(openAt('2026-06-08') + 600_000);
    const cron = (secret: string) =>
      tick(
        new NextRequest('http://x/api/cron/tick', {
          headers: { authorization: `Bearer ${secret}` },
        }),
        { params: Promise.resolve({}) },
      );
    expect((await cron('wrong')).status).toBe(401);
    expect(await (await cron('tick-tock')).json()).toEqual({ leagues: 1 });
    expect((await getSnapshot(id, host.id))!.view.week!.status).toBe('live');

    // KO splits 2 for 1 on Wednesday and also rises 10%.
    at(openAt('2026-06-10') + 600_000);
    provider.close.KO = base('KO') / 2;
    provider.price.KO = (base('KO') / 2) * 1.1;
    const board = await getBoard(id, host.id);
    const line = board.scores[host.id]!.lines.find((l) => l.symbol === 'KO')!;
    expect(line.change).toBeCloseTo(10, 1);
    expect(board.quotes.KO![1]).toBeCloseTo(10, 1);

    // Friday evening: too early at first, then final.
    at(closeAt('2026-06-12') + 10 * 60_000);
    expect((await getSnapshot(id, host.id))!.view.week!.round).toBe(1);
    at(closeAt('2026-06-12') + 40 * 60_000);
    await cron('tick-tock');
    const done = (await getSnapshot(id, host.id))!.view;
    expect(done.week!.round).toBe(2);
    expect(done.recaps).toHaveLength(1);
    const [row] = await (await db()).select().from(leagues).where(eq(leagues.id, id));
    expect(row!.dueAt).toBe(openAt('2026-06-15'));
  });

  it('has recorded that split once, and rescaled the past', async () => {
    const database = await db();
    const rows = await database.select().from(splits);
    expect(rows).toMatchObject([{ symbol: 'KO', ratio: 2 }]);
    const [old] = await database
      .select()
      .from(dailyBars)
      .where(and(eq(dailyBars.symbol, 'KO'), eq(dailyBars.date, '2025-11-03')));
    expect(old!.c).toBeCloseTo(base('KO') / 2);
  });
});

describe('practice', () => {
  const buy = (symbol: string) => ({
    type: 'order' as const,
    order: {
      symbol,
      side: 'buy' as const,
      type: 'market' as const,
      units: 5_000,
      priceCents: null,
    },
  });

  it('trades in the sandbox, moves time on, and awards badges', async () => {
    const start = await getPractice(friend.id, 'sandbox');
    expect(JSON.stringify(start)).not.toContain('seed');
    let view = await practiceCommand(friend.id, 'sandbox', buy('AAPL'));
    expect(view.portfolio.positions.AAPL!.units).toBe(5_000);
    view = await practiceCommand(friend.id, 'sandbox', { type: 'forward', days: 21 });
    expect(view.portfolio.history).toHaveLength(21);
    const progress = await finishLesson(friend.id, 'share', 0);
    expect(progress.lessons).toEqual(['share']);
    expect(Object.keys(progress.badges)).toEqual(
      expect.arrayContaining(['first-trade', 'month', 'manager']),
    );
    await expect(finishLesson(friend.id, 'percent', 0)).rejects.toThrow(/Not quite/);
    view = await practiceCommand(friend.id, 'sandbox', { type: 'reset' });
    expect(view.portfolio.positions).toEqual({});
  });

  it('trades at live prices, two orders at once, and never skips real time', async () => {
    at(openAt('2026-06-16') + 3_600_000);
    await getPractice(friend.id, 'live');
    await Promise.all([
      practiceCommand(friend.id, 'live', buy('AAPL')),
      practiceCommand(friend.id, 'live', buy('MSFT')),
    ]);
    const view = await getPractice(friend.id, 'live');
    expect(Object.keys(view.portfolio.positions).sort()).toEqual(['AAPL', 'MSFT']);
    expect(view.portfolio.cash).toBe(10_000_000 - 5 * 12_000 - 5 * base('MSFT') * 100);
    await expect(practiceCommand(friend.id, 'live', { type: 'forward', days: 1 })).rejects.toThrow(
      /Only the sandbox/,
    );
    at(openAt('2026-06-18') + 3_600_000);
    expect((await getPractice(friend.id, 'live')).portfolio.history).toHaveLength(2);
  });
});
