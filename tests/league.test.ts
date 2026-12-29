import { describe, expect, it } from 'vitest';
import {
  advance,
  applyCommand,
  finalAt,
  joinLeague,
  newLeague,
  onTheClock,
  type LeagueCommand,
  type Notice,
} from '@/game/league/league';
import { RANKED } from '@/game/league/bots';
import { liveScore, roundRobin, scoreLineup, standings } from '@/game/league/scoring';
import {
  leagueSchema,
  ROSTER_SIZE,
  toView,
  type League,
  type LeagueSettings,
} from '@/game/league/state';
import { closeAt, openAt } from '@/game/market/calendar';
import type { Market } from '@/game/market/market';
import { noon, sandboxMarket } from '@/game/market/sandbox';
import { STOCKS } from '@/game/market/universe';
import { Rng } from '@/game/rng';

const settings: LeagueSettings = {
  name: 'Office League',
  market: 'sandbox',
  weeks: 4,
  playoffTeams: 4,
  pickSeconds: 30,
};
const T0 = Date.UTC(2026, 5, 2, 12);

/** Plays a league the way the server does: catch up, apply, catch up again. */
class Table {
  now = T0;
  notices: Notice[] = [];
  league: League;
  constructor(over: Partial<LeagueSettings> = {}, people = 2, seed = 11) {
    this.league = newLeague({ ...settings, ...over }, { id: 'u0', name: 'Ann' }, seed);
    for (let i = 1; i < people; i++)
      this.league = joinLeague(this.league, { id: `u${i}`, name: `P${i}` });
  }
  market(): Market {
    const s = this.league.sandbox!;
    return sandboxMarket(s.seed, s.now);
  }
  tick(market?: Market) {
    const out = advance(this.league, this.now, market ?? this.market());
    this.league = out.league;
    this.notices.push(...out.notices);
  }
  do(user: string, command: LeagueCommand, market?: Market) {
    this.tick(market);
    const out = applyCommand(this.league, user, command, this.now, market ?? this.market());
    this.league = out.league;
    this.notices.push(...out.notices);
    this.tick(market);
  }
  draft() {
    this.do('u0', { type: 'startDraft' });
    this.now += 3_600_000 * 3;
    this.tick();
  }
}

function checkSound(s: League) {
  leagueSchema.parse(s);
  const all = Object.values(s.rosters).flat();
  expect(new Set(all).size).toBe(all.length);
  if (s.phase !== 'season') return;
  for (const t of s.teams) {
    expect(s.rosters[t.id]).toHaveLength(ROSTER_SIZE);
    const { longs, captain, short } = s.lineups[t.id]!;
    for (const x of [...longs, ...(short ? [short] : [])]) expect(s.rosters[t.id]).toContain(x);
    if (captain) expect(longs).toContain(captain);
  }
}

describe('draft', () => {
  it('snakes, uses queues, and fills every roster', () => {
    const t = new Table({}, 4);
    t.do('u2', { type: 'setQueue', symbols: ['KO', 'PEP'] });
    t.do('u0', { type: 'startDraft' });
    const { order } = t.league.draft!;
    t.now += 3_600_000 * 3;
    t.tick();
    const { picks } = t.league.draft!;
    expect(picks.slice(0, 4).map((p) => p.team)).toEqual(order);
    expect(picks.slice(4, 8).map((p) => p.team)).toEqual([...order].reverse());
    expect(t.league.rosters.u2).toContain('KO');
    expect(t.league.rosters.u2).toContain('PEP');
    expect(t.league.phase).toBe('season');
    checkSound(t.league);
  });

  it('gives a person their full time, then picks for them', () => {
    const t = new Table({ pickSeconds: 30 }, 4);
    t.do('u0', { type: 'startDraft' });
    const first = onTheClock(t.league)!;
    t.now += 34_000;
    t.tick();
    expect(onTheClock(t.league)).toBe(first);
    t.now += 2_000;
    t.tick();
    expect(t.league.draft!.picks).toMatchObject([{ team: first, auto: true }]);
  });

  it('hurries once everyone has asked for automatic picks', () => {
    const t = new Table({}, 1);
    t.do('u0', { type: 'startDraft' });
    t.do('u0', { type: 'setAutopilot', on: true });
    // Whoever was on the clock finishes at the old pace, then the rest takes seconds.
    t.now += 12_000;
    t.tick();
    expect(t.league.phase).toBe('season');
  });

  it('only lets the right person pick a free stock', () => {
    const t = new Table({}, 4);
    t.do('u0', { type: 'startDraft' });
    const [a, b] = t.league.draft!.order as [string, string];
    expect(() => t.do(b, { type: 'pick', symbol: 'NVDA' })).toThrow(/not your pick/);
    t.do(a, { type: 'pick', symbol: 'NVDA' });
    expect(() => t.do(b, { type: 'pick', symbol: 'NVDA' })).toThrow(/already been taken/);
    expect(() => t.do(b, { type: 'pick', symbol: 'FAKE' })).toThrow(/not available/);
    expect(t.notices.some((n) => n.to[0] === b && /on the clock/.test(n.text))).toBe(true);
  });

  it('fills empty and odd seats with computer teams', () => {
    const three = new Table({}, 3);
    three.draft();
    expect(three.league.teams).toHaveLength(4);
    const five = new Table({}, 5);
    five.draft();
    expect(five.league.teams).toHaveLength(6);
    expect(() => joinLeague(five.league, { id: 'late', name: 'Late' })).toThrow(/already started/);
  });

  it('gives automatic teams varied, sensible rosters', () => {
    const t = new Table({}, 1);
    t.draft();
    for (const roster of Object.values(t.league.rosters)) {
      const sectors = roster.map((x) => STOCKS.find((s) => s.symbol === x)!.sector);
      for (const s of sectors) expect(sectors.filter((x) => x === s).length).toBeLessThan(4);
    }
    expect(RANKED.slice(0, 30).map((s) => s.symbol)).toEqual(
      expect.arrayContaining(['NVDA', 'TSLA']),
    );
  });
});

describe('scoring', () => {
  const market: Market = {
    now: 0,
    quote: () => null,
    bar: (s) => (s === 'NONE' ? null : { o: 100, h: 1, l: 1, c: 1 }),
  };
  it('doubles the captain and pays the short when it falls', () => {
    const prices: Record<string, number> = { A: 105, B: 98, C: 90 };
    const score = scoreLineup(
      { longs: ['A', 'B', 'NONE'], captain: 'A', short: 'C' },
      '2026-01-05',
      (s) => prices[s] ?? 100,
      market,
    );
    expect(score.lines.map((l) => l.points)).toEqual([10, -2, 0, 10]);
    expect(score.lines[2]!.change).toBeNull();
    expect(score.total).toBe(18);
  });

  it.each([4, 6, 8, 10, 12])('schedules %i teams fairly', (n) => {
    const ids = Array.from({ length: n }, (_, i) => `t${i}`);
    const games = roundRobin(ids, n - 1);
    const pairs = new Set(games.map((g) => [g.home, g.away].sort().join()));
    expect(pairs.size).toBe((n * (n - 1)) / 2);
    for (let round = 1; round < n; round++) {
      const playing = games.filter((g) => g.round === round).flatMap((g) => [g.home, g.away]);
      expect(new Set(playing).size).toBe(n);
    }
  });
});

describe('in season', () => {
  const ready = () => {
    const t = new Table({}, 4);
    t.draft();
    return t;
  };
  const free = (t: Table, n = 0) => {
    const taken = new Set(Object.values(t.league.rosters).flat());
    return STOCKS.filter((s) => !taken.has(s.symbol))[n]!.symbol;
  };

  it('scores the lineup that was locked, whatever changes later', () => {
    const t = ready();
    const roster = t.league.rosters.u0!;
    const mine = { longs: roster.slice(0, 5), captain: roster[2]!, short: roster[8]! };
    t.do('u0', { type: 'setLineup', ...mine });
    t.do('u0', { type: 'fastForward', to: 'day' });
    expect(t.league.week!.status).toBe('live');
    t.do('u0', {
      type: 'setLineup',
      longs: roster.slice(3, 8),
      captain: roster[3]!,
      short: null,
    });
    expect(t.league.week!.locked.u0).toEqual(mine);
    expect(liveScore(t.league, 'u0', t.market())!.lines).toHaveLength(6);
    t.do('u0', { type: 'fastForward', to: 'week' });
    const game = t.league.schedule.find((m) => m.round === 1 && [m.home, m.away].includes('u0'))!;
    const side = game.home === 'u0' ? game.result!.home : game.result!.away;
    expect(side.lines.map((l) => l.symbol)).toEqual([...mine.longs, mine.short]);
    expect(side.total).toBeCloseTo(
      side.lines.reduce((n, l) => n + l.points, 0),
      1,
    );
  });

  it('completes a lineup left empty', () => {
    const t = ready();
    t.do('u1', { type: 'setLineup', longs: [], captain: null, short: null });
    t.do('u0', { type: 'fastForward', to: 'day' });
    expect(t.league.week!.locked.u1!.longs).toHaveLength(5);
    expect(t.league.week!.locked.u1!.short).not.toBeNull();
  });

  it('settles competing claims by waiver order, then sends the winner to the back', () => {
    const t = ready();
    t.do('u0', { type: 'fastForward', to: 'day' });
    const [target, other] = [free(t), free(t, 1)];
    const [first, second] = t.league.waiverOrder as [string, string];
    const drop = (id: string) => t.league.rosters[id]![0]!;
    t.do(second, { type: 'claim', add: target, drop: drop(second) });
    t.do(second, { type: 'claim', add: other, drop: drop(second) });
    t.do(first, { type: 'claim', add: target, drop: drop(first) });
    expect(toView(t.league, first).claims).toHaveLength(1);
    t.do('u0', { type: 'fastForward', to: 'week' });
    expect(t.league.rosters[first]).toContain(target);
    expect(t.league.rosters[second]).toContain(other);
    expect(t.league.rosters[second]).not.toContain(target);
    expect(t.league.waiverOrder.slice(-2)).toEqual([first, second]);
    checkSound(t.league);
  });

  it('signs free agents at once between weeks', () => {
    const t = ready();
    const [add, drop] = [free(t), t.league.rosters.u1![4]!];
    t.do('u1', { type: 'claim', add, drop });
    expect(t.league.rosters.u1).toContain(add);
    expect(t.league.lineups.u1!.longs).not.toContain(drop);
    checkSound(t.league);
  });

  it('trades fairly, and cancels offers the trade makes impossible', () => {
    const t = ready();
    const [a, b, c] = [t.league.rosters.u0!, t.league.rosters.u1!, t.league.rosters.u2!];
    const offer = { type: 'proposeTrade', note: 'fair?' } as const;
    t.do('u0', { ...offer, to: 'u1', give: [a[0]!], get: [b[0]!] });
    t.do('u0', { ...offer, to: 'u2', give: [a[0]!], get: [c[0]!] });
    const [one, two] = t.league.trades;
    expect(() => t.do('u2', { type: 'answerTrade', id: one!.id, accept: true })).toThrow();
    t.do('u1', { type: 'answerTrade', id: one!.id, accept: true });
    expect(t.league.rosters.u0).toContain(b[0]);
    expect(t.league.rosters.u1).toContain(a[0]);
    expect(t.league.trades.find((x) => x.id === two!.id)!.status).toBe('expired');
    expect(() => t.do('u0', { ...offer, to: 'u1', give: a.slice(1, 3), get: [b[1]!] })).toThrow(
      /same number/,
    );
    checkSound(t.league);
  });

  it('keeps private things private', () => {
    const t = new Table({}, 4);
    t.do('u1', { type: 'setQueue', symbols: ['KO'] });
    t.draft();
    const [a, b] = [t.league.rosters.u0!, t.league.rosters.u1!];
    t.do('u0', { type: 'proposeTrade', to: 'u1', give: [a[0]!], get: [b[0]!], note: 'secret' });
    const seen = JSON.stringify(toView(t.league, 'u2'));
    expect(seen).not.toContain('secret');
    expect(seen).not.toContain('"rng"');
    expect(seen).not.toContain('"seed"');
    expect(seen).not.toContain('"queues"');
  });
});

describe('live leagues', () => {
  /** Monday 2026-06-08 to Friday 2026-06-12, with prices that can be taken away. */
  function live() {
    const t = new Table({ market: 'live' }, 4);
    const market = (known = true): Market => ({
      now: t.now,
      quote: () => ({ price: 110, previousClose: 100, at: t.now }),
      bar: () => (known ? { o: 100, h: 112, l: 99, c: 110 } : null),
    });
    t.do('u0', { type: 'startDraft' }, market());
    t.now += 3_600_000 * 3;
    t.tick(market());
    return { t, market };
  }

  it('follows the real calendar and cannot be fast-forwarded', () => {
    const { t, market } = live();
    expect(t.league.week).toMatchObject({ first: '2026-06-08', last: '2026-06-12' });
    expect(() => t.do('u0', { type: 'fastForward', to: 'day' }, market())).toThrow(/real market/);
    t.now = openAt('2026-06-08') - 1;
    t.tick(market());
    expect(t.league.week!.status).toBe('open');
    t.now = openAt('2026-06-08');
    t.tick(market());
    expect(t.league.week!.status).toBe('live');
    t.now = closeAt('2026-06-12') + 60_000;
    t.tick(market());
    expect(t.league.week!.round).toBe(1);
  });

  it('waits for missing prices, but not forever', () => {
    const { t, market } = live();
    t.now = openAt('2026-06-08');
    t.tick(market());
    t.now = finalAt({ last: '2026-06-12' });
    t.tick(market(false));
    expect(t.league.week!.round).toBe(1);
    t.now += 47 * 3_600_000;
    t.tick(market(false));
    expect(t.league.week!.round).toBe(1);
    t.now += 2 * 3_600_000;
    t.tick(market(false));
    expect(t.league.week!.round).toBe(2);
  });

  it('skips to the next unplayed week when nobody looked for a month', () => {
    const { t, market } = live();
    t.now = openAt('2026-06-08');
    t.tick(market());
    t.now = noon('2026-07-08');
    t.tick(market());
    expect(t.league.week).toMatchObject({ round: 2, first: '2026-07-13', status: 'open' });
  });

  it('does nothing, and says so, when nothing is due', () => {
    const { t, market } = live();
    const before = t.league;
    t.tick(market());
    expect(t.league).toBe(before);
  });
});

describe('whole seasons', () => {
  const cases = [4, 5, 6].flatMap((weeks) =>
    ([2, 4] as const).flatMap((playoffTeams) =>
      [1, 6, 12].map((people) => ({ weeks, playoffTeams, people })),
    ),
  );
  it.each(cases)('$people people, $weeks weeks, $playoffTeams in the playoffs', (c) => {
    const t = new Table(c, c.people, c.people * 100 + c.weeks);
    const rng = new Rng(c.people + c.weeks);
    const users = t.league.teams.map((x) => x.id);
    for (let season = 1; season <= 2; season++) {
      t.draft();
      checkSound(t.league);
      for (let guard = 0; t.league.phase === 'season' && guard < 80; guard++) {
        const user = rng.pick(users);
        const roster = t.league.rosters[user]!;
        const rival = rng.pick(t.league.teams).id;
        const moves: LeagueCommand[] = [
          { type: 'claim', add: rng.pick(STOCKS).symbol, drop: rng.pick(roster) },
          { type: 'setLineup', longs: roster.slice(2, 7), captain: roster[3]!, short: roster[0]! },
          {
            type: 'proposeTrade',
            to: rival,
            give: [rng.pick(roster)],
            get: [rng.pick(t.league.rosters[rival]!)],
            note: '',
          },
          { type: 'say', text: 'hello' },
        ];
        try {
          t.do(user, rng.pick(moves));
        } catch (e) {
          expect((e as Error).constructor.name).toBe('RuleError');
        }
        const offer = t.league.trades.find((x) => x.status === 'open');
        if (offer) t.do(offer.to, { type: 'answerTrade', id: offer.id, accept: rng.next() < 0.5 });
        checkSound(t.league);
        t.do('u0', { type: 'fastForward', to: rng.next() < 0.5 ? 'day' : 'week' });
        checkSound(t.league);
      }
      expect(t.league.phase).toBe('finished');
      expect(t.league.honours).toHaveLength(season);
      const table = standings(t.league);
      expect(table.reduce((n, r) => n + r.wins - r.losses, 0)).toBe(0);
      for (const row of table) expect(row.wins + row.losses + row.ties).toBe(c.weeks);
      const rounds = c.weeks + (c.playoffTeams === 4 ? 2 : 1);
      expect(t.league.recaps).toHaveLength(rounds * season);
      const champion = t.league.schedule.find((m) => m.stage === 'final')!.result!.winner!;
      expect(table.slice(0, c.playoffTeams).map((r) => r.team)).toContain(champion);
      if (season === 1) {
        const worst = table.at(-1)!.team;
        t.do('u0', { type: 'newSeason' });
        t.do('u0', { type: 'startDraft' });
        expect(t.league.draft!.order[0]).toBe(worst);
        t.now += 3_600_000 * 3;
        t.tick();
        t.league = { ...t.league, phase: 'lobby' };
      }
    }
  });
});
