import { z } from 'zod';
import { RuleError } from '../errors';
import { closeAt, nextTradingDay, currentSession, openAt, weekAfter } from '../market/calendar';
import type { Market } from '../market/market';
import { noon, SANDBOX_START } from '../market/sandbox';
import { findStock, STOCKS } from '../market/universe';
import { Rng } from '../rng';
import { autoLineup, autoPick, BOT_TEAMS, fairForBot } from './bots';
import { writeRecap } from './recap';
import { finalScore, roundRobin, standings } from './scoring';
import {
  leagueSettingsSchema,
  LONGS,
  MAX_TEAMS,
  MIN_TEAMS,
  REACTIONS,
  ROSTER_SIZE,
  teamOf,
  type FeedItem,
  type League,
  type LeagueSettings,
  type Lineup,
  type Matchup,
} from './state';

const symbols = (max: number) => z.array(z.string().max(6)).max(max);

export const commandSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('editTeam'),
    name: z.string().trim().min(1).max(24),
    kit: z.number().int().min(0).max(11),
  }),
  z.object({ type: z.literal('addBot') }),
  z.object({ type: z.literal('removeTeam'), team: z.string() }),
  z.object({ type: z.literal('updateSettings'), settings: leagueSettingsSchema }),
  z.object({ type: z.literal('startDraft') }),
  z.object({ type: z.literal('pick'), symbol: z.string().max(6) }),
  z.object({ type: z.literal('setQueue'), symbols: symbols(40) }),
  z.object({ type: z.literal('setAutopilot'), on: z.boolean() }),
  z.object({
    type: z.literal('setLineup'),
    longs: symbols(LONGS),
    captain: z.string().nullable(),
    short: z.string().nullable(),
  }),
  z.object({ type: z.literal('claim'), add: z.string().max(6), drop: z.string().max(6) }),
  z.object({ type: z.literal('cancelClaim'), id: z.number().int() }),
  z.object({
    type: z.literal('proposeTrade'),
    to: z.string(),
    give: symbols(3).min(1),
    get: symbols(3).min(1),
    note: z.string().trim().max(200),
  }),
  z.object({ type: z.literal('answerTrade'), id: z.number().int(), accept: z.boolean() }),
  z.object({ type: z.literal('withdrawTrade'), id: z.number().int() }),
  z.object({ type: z.literal('say'), text: z.string().trim().min(1).max(500) }),
  z.object({ type: z.literal('react'), id: z.number().int(), emoji: z.enum(REACTIONS) }),
  z.object({ type: z.literal('fastForward'), to: z.enum(['day', 'week']) }),
  z.object({ type: z.literal('newSeason') }),
]);
export type LeagueCommand = z.infer<typeof commandSchema>;

/** Something a manager should hear about even when the league is not on their screen. */
export interface Notice {
  to: string[];
  kind: 'draft' | 'trade' | 'waiver' | 'result' | 'season';
  text: string;
}
export interface Outcome {
  league: League;
  notices: Notice[];
}

const FEED_LIMIT = 300;
const BOT_THINKS_MS = 1_500;
/** Once nobody is choosing for themselves, there is no suspense to keep. */
const RUSH_MS = 150;
const TRADE_LIFE_MS = 3 * 86_400_000;
/** Free data can arrive a quarter of an hour late, so wait before calling a week final. */
export const SETTLE_DELAY_MS = 20 * 60_000;
/** After this long a missing price counts as no change, so one gap cannot freeze a league. */
const GIVE_UP_MS = 48 * 3_600_000;

export function newLeague(
  settings: LeagueSettings,
  commissioner: { id: string; name: string },
  seed: number,
): League {
  return {
    schema: 1,
    settings,
    commissionerId: commissioner.id,
    phase: 'lobby',
    season: 1,
    teams: [humanTeam(commissioner, 0)],
    sandbox: settings.market === 'sandbox' ? { seed: seed | 0, now: noon(SANDBOX_START) } : null,
    draft: null,
    queues: {},
    autopilot: [],
    rosters: {},
    lineups: {},
    week: null,
    schedule: [],
    waiverOrder: [],
    claims: [],
    trades: [],
    feed: [],
    recaps: [],
    honours: [],
    nextId: 1,
    rng: (seed ^ 0x5bd1e995) | 0,
  };
}

const humanTeam = (user: { id: string; name: string }, kit: number) => ({
  id: user.id,
  name: `Team ${user.name}`.slice(0, 24),
  manager: user.name,
  bot: false,
  kit,
});

const freeKit = (s: League): number => {
  const used = new Set(s.teams.map((t) => t.kit));
  return Array.from({ length: MAX_TEAMS }, (_, i) => i).find((i) => !used.has(i)) ?? 0;
};

export function joinLeague(prev: League, user: { id: string; name: string }): League {
  if (prev.teams.some((t) => t.id === user.id)) return prev;
  if (prev.phase !== 'lobby') throw new RuleError('This league has already started its season.');
  const s = structuredClone(prev);
  if (s.teams.length >= MAX_TEAMS) {
    // A person always beats a computer to a seat.
    const bot = s.teams.findLastIndex((t) => t.bot);
    if (bot < 0) throw new RuleError('This league is full.');
    s.teams.splice(bot, 1);
  }
  s.teams.push(humanTeam(user, freeKit(s)));
  return s;
}

/** League time: pretend in a sandbox, real otherwise. */
export const leagueNow = (s: Pick<League, 'sandbox'>, now: number): number => s.sandbox?.now ?? now;

/** Everything a league needs prices for right now. */
export function leagueSymbols(s: League): string[] {
  const locked = Object.values(s.week?.locked ?? {}).flatMap((l) => [...l.longs, l.short ?? '']);
  return [...new Set([...Object.values(s.rosters).flat(), ...locked])].filter(Boolean);
}

class Run {
  notices: Notice[] = [];
  constructor(
    public s: League,
    /** League time. */
    public now: number,
    /** The clock on the wall, which the draft always uses. */
    public real: number,
    public market: Market,
  ) {}

  post(kind: FeedItem['kind'], team: string | null, text: string): void {
    this.s.feed.push({ id: this.s.nextId++, at: this.real, kind, team, text, reactions: {} });
    if (this.s.feed.length > FEED_LIMIT) this.s.feed.splice(0, this.s.feed.length - FEED_LIMIT);
  }
  tell(to: string[], kind: Notice['kind'], text: string): void {
    const people = to.filter((id) => !teamOf(this.s, id).bot);
    if (people.length > 0) this.notices.push({ to: people, kind, text });
  }
  everyone(kind: Notice['kind'], text: string): void {
    this.tell(
      this.s.teams.map((t) => t.id),
      kind,
      text,
    );
  }
  random(): number {
    const rng = new Rng(this.s.rng);
    const n = rng.next();
    this.s.rng = rng.state;
    return n;
  }
  name(id: string): string {
    return teamOf(this.s, id).name;
  }
}

// ------------------------------------------------------------------ draft

export function onTheClock(s: Pick<League, 'draft'>): string | null {
  if (!s.draft) return null;
  const { order, picks } = s.draft;
  if (picks.length >= order.length * ROSTER_SIZE) return null;
  const round = Math.floor(picks.length / order.length);
  const place = picks.length % order.length;
  return order[round % 2 === 0 ? place : order.length - 1 - place]!;
}

function startClock(r: Run, from: number): void {
  const { s } = r;
  const team = onTheClock(s);
  if (!team) return;
  const plays = (id: string) => !teamOf(s, id).bot && !s.autopilot.includes(id);
  const automatic = !plays(team);
  const pause = s.draft!.order.some(plays) ? BOT_THINKS_MS : RUSH_MS;
  s.draft!.deadline = from + (automatic ? pause : s.settings.pickSeconds * 1000);
  if (!automatic) r.tell([team], 'draft', `You are on the clock in ${s.settings.name}.`);
}

function makePick(r: Run, symbol: string, auto: boolean, at: number): void {
  const { s } = r;
  const team = onTheClock(s)!;
  s.draft!.picks.push({ team, symbol, auto });
  s.rosters[team] = [...(s.rosters[team] ?? []), symbol];
  if (onTheClock(s)) startClock(r, at);
  else beginSeason(r);
}

const takenSymbols = (s: League): Set<string> => new Set(Object.values(s.rosters).flat());

/** A live league cannot use a stock that has stopped trading or changed its ticker. */
const tradable = (r: Run, symbol: string): boolean =>
  Boolean(findStock(symbol)) && (Boolean(r.s.sandbox) || r.market.quote(symbol) !== null);

/** The next moment at which `advance` has something to do, or null when only a command can. */
export function nextDue(s: League): number | null {
  if (s.phase === 'draft') return s.draft!.deadline;
  if (s.phase !== 'season' || s.sandbox) return null;
  return s.week!.status === 'open' ? lockAt(s) : finalAt(s.week!);
}

function runDraft(r: Run): boolean {
  const { s } = r;
  if (s.phase !== 'draft' || !s.draft || r.real < s.draft.deadline) return false;
  const team = onTheClock(s)!;
  const { deadline } = s.draft;
  const queue = s.queues[team] ?? [];
  const unavailable = takenSymbols(s);
  for (const { symbol } of STOCKS) if (!tradable(r, symbol)) unavailable.add(symbol);
  const symbol = autoPick(unavailable, s.rosters[team] ?? [], queue, r.random());
  makePick(r, symbol, true, deadline);
  return true;
}

function beginSeason(r: Run): void {
  const { s } = r;
  s.phase = 'season';
  s.schedule = roundRobin([...s.draft!.order], s.settings.weeks);
  s.waiverOrder = [...s.draft!.order].reverse();
  s.week = { round: 1, ...weekAfter(r.now), status: 'open', locked: {} };
  for (const t of s.teams) s.lineups[t.id] = autoLineup(s.rosters[t.id]!, r.market);
  r.post('league', null, 'The draft is complete. Set your lineup before the opening bell.');
  r.everyone('season', `The ${s.settings.name} draft is done. Set your first lineup.`);
}

// ------------------------------------------------------------------ the week

const lockAt = (s: League): number => openAt(s.week!.first);
export const finalAt = (week: { last: string }): number => closeAt(week.last) + SETTLE_DELAY_MS;

function runWeek(r: Run): boolean {
  const { s, now, market } = r;
  if (s.phase !== 'season' || !s.week) return false;
  if (s.week.status === 'open') {
    if (now < lockAt(s)) return false;
    for (const t of s.teams) {
      const roster = s.rosters[t.id]!;
      s.lineups[t.id] = autoLineup(roster, market, t.bot ? undefined : s.lineups[t.id]);
    }
    s.week.locked = structuredClone(s.lineups);
    s.week.status = 'live';
    return true;
  }
  if (now < finalAt(s.week)) return false;
  const playing = roundGames(s);
  const missing = playing
    .flatMap((m) => [m.home, m.away])
    .some((id) => finalScore(s, id, market).lines.some((l) => l.change === null));
  if (missing && now < finalAt(s.week) + GIVE_UP_MS) return false;
  finishWeek(r, playing);
  return true;
}

const roundGames = (s: League): Matchup[] => s.schedule.filter((m) => m.round === s.week!.round);

function finishWeek(r: Run, games: Matchup[]): void {
  const { s, market } = r;
  const table = standings(s).map((row) => row.team);
  const { round } = s.week!;
  for (const m of games) {
    const [home, away] = [finalScore(s, m.home, market), finalScore(s, m.away, market)];
    let winner: string | null =
      home.total === away.total ? null : home.total > away.total ? m.home : m.away;
    // A playoff cannot be drawn: the higher seed goes through.
    if (winner === null && m.stage !== 'regular')
      winner = table.indexOf(m.home) < table.indexOf(m.away) ? m.home : m.away;
    m.result = { home, away, winner };
    for (const [own, other, mine, theirs] of [
      [m.home, m.away, home, away],
      [m.away, m.home, away, home],
    ] as const) {
      const verb = winner === null ? 'drew with' : winner === own ? 'beat' : 'lost to';
      r.tell(
        [own],
        'result',
        `You ${verb} ${r.name(other)}, ${mine.total.toFixed(1)} to ${theirs.total.toFixed(1)}.`,
      );
    }
  }
  const recap = writeRecap(s, round);
  s.recaps.push(recap);
  r.post('result', null, `Week ${round}: ${recap.headline}.`);
  processClaims(r);

  const next = nextRound(s, round);
  if (next === null) {
    finishSeason(r);
    return;
  }
  s.schedule.push(...next);
  const from = closeAt(s.week!.last);
  const dates = weekAfter(from);
  // After a long gap, skip to a week that has not started rather than score one nobody saw.
  const upcoming = openAt(dates.first) > r.now ? dates : weekAfter(r.now);
  s.week = { round: round + 1, ...upcoming, status: 'open', locked: {} };
}

/** Playoff games for the round after this one, none during the season, or null at the end. */
function nextRound(s: League, round: number): Matchup[] | null {
  const { weeks, playoffTeams } = s.settings;
  if (round < weeks) return [];
  const seeds = standings(s).map((row) => row.team);
  const game = (stage: Matchup['stage'], home: string, away: string): Matchup => ({
    round: round + 1,
    stage,
    home,
    away,
    result: null,
  });
  if (round === weeks) {
    return playoffTeams === 4
      ? [game('semifinal', seeds[0]!, seeds[3]!), game('semifinal', seeds[1]!, seeds[2]!)]
      : [game('final', seeds[0]!, seeds[1]!)];
  }
  const semis = s.schedule.filter((m) => m.round === round && m.stage === 'semifinal');
  if (semis.length === 0) return null;
  const winners = semis.map((m) => m.result!.winner!);
  const losers = semis.map((m) => (m.result!.winner === m.home ? m.away : m.home));
  const bySeed = (a: string, b: string) => seeds.indexOf(a) - seeds.indexOf(b);
  const [finalists, others] = [winners.sort(bySeed), losers.sort(bySeed)];
  return [game('final', finalists[0]!, finalists[1]!), game('third', others[0]!, others[1]!)];
}

function finishSeason(r: Run): void {
  const { s } = r;
  const final = s.schedule.find((m) => m.stage === 'final')!;
  const champion = final.result!.winner!;
  const scores = s.schedule.flatMap((m) =>
    m.result
      ? [
          { team: m.home, round: m.round, score: m.result.home },
          { team: m.away, round: m.round, score: m.result.away },
        ]
      : [],
  );
  const best = scores.reduce((a, b) => (b.score.total > a.score.total ? b : a));
  const totals = new Map<string, { team: string; symbol: string; points: number }>();
  for (const { team, score } of scores)
    for (const line of score.lines) {
      const key = `${team}|${line.symbol}`;
      const entry = totals.get(key) ?? { team, symbol: line.symbol, points: 0 };
      entry.points = Math.round((entry.points + line.points) * 100) / 100;
      totals.set(key, entry);
    }
  // Names, not ids: a trophy should survive a team leaving or changing its name.
  s.honours.push({
    season: s.season,
    champion: r.name(champion),
    runnerUp: r.name(champion === final.home ? final.away : final.home),
    bestWeek: { team: r.name(best.team), points: best.score.total, round: best.round },
    bestPick: (() => {
      const top = [...totals.values()].reduce((a, b) => (b.points > a.points ? b : a));
      return { ...top, team: r.name(top.team) };
    })(),
  });
  s.phase = 'finished';
  s.week = null;
  s.claims = [];
  for (const t of s.trades) if (t.status === 'open') t.status = 'expired';
  r.post('league', champion, `${r.name(champion)} win season ${s.season}!`);
  r.everyone('season', `${r.name(champion)} won ${s.settings.name}, season ${s.season}.`);
}

// ------------------------------------------------------------------ roster moves

function swapPlayer(r: Run, team: string, add: string, drop: string): void {
  const { s } = r;
  s.rosters[team] = s.rosters[team]!.map((x) => (x === drop ? add : x));
  repairLineup(r, team);
  // Offers that mention a stock which has moved on can no longer happen.
  for (const t of s.trades) {
    if (t.status !== 'open') continue;
    const still =
      t.give.every((x) => s.rosters[t.from]!.includes(x)) &&
      t.get.every((x) => s.rosters[t.to]!.includes(x));
    if (!still) t.status = 'expired';
  }
}

function repairLineup(r: Run, team: string): void {
  r.s.lineups[team] = autoLineup(r.s.rosters[team]!, r.market, r.s.lineups[team]);
}

function processClaims(r: Run): void {
  const { s } = r;
  const pending = [...s.claims];
  s.claims = [];
  const failed: typeof pending = [];
  for (;;) {
    const team = s.waiverOrder.find((id) => pending.some((c) => c.team === id));
    if (!team) break;
    const index = pending.findIndex((c) => c.team === team);
    const [claim] = pending.splice(index, 1);
    const { add, drop } = claim!;
    if (takenSymbols(s).has(add) || !s.rosters[team]!.includes(drop)) {
      failed.push(claim!);
      continue;
    }
    swapPlayer(r, team, add, drop);
    s.waiverOrder = [...s.waiverOrder.filter((id) => id !== team), team];
    r.post('move', team, `claim ${add} and drop ${drop}`);
    r.tell([team], 'waiver', `Your claim worked: ${add} is yours, ${drop} is gone.`);
  }
  for (const c of failed) r.tell([c.team], 'waiver', `Your claim for ${c.add} did not go through.`);
}

function completeTrade(r: Run, id: number): void {
  const { s } = r;
  const trade = s.trades.find((t) => t.id === id)!;
  const { from, to, give, get } = trade;
  trade.status = 'accepted';
  s.rosters[from] = [...s.rosters[from]!.filter((x) => !give.includes(x)), ...get];
  s.rosters[to] = [...s.rosters[to]!.filter((x) => !get.includes(x)), ...give];
  repairLineup(r, from);
  repairLineup(r, to);
  for (const t of s.trades) {
    const touched = [...t.give, ...t.get].some((x) => give.includes(x) || get.includes(x));
    if (t.status === 'open' && touched) t.status = 'expired';
  }
  r.post('trade', from, `send ${give.join(', ')} to ${r.name(to)} for ${get.join(', ')}`);
  r.tell([from], 'trade', `${r.name(to)} accepted your trade. You receive ${get.join(', ')}.`);
}

function runTrades(r: Run): boolean {
  const { s } = r;
  for (const t of s.trades) {
    if (t.status !== 'open') continue;
    if (r.real - t.at > TRADE_LIFE_MS) {
      t.status = 'expired';
      return true;
    }
    if (teamOf(s, t.to).bot && s.phase === 'season') {
      if (fairForBot(t.give, t.get)) completeTrade(r, t.id);
      else {
        t.status = 'declined';
        r.tell([t.from], 'trade', `${r.name(t.to)} turned down your trade.`);
      }
      return true;
    }
  }
  return false;
}

/**
 * Move a league on to the present: automatic picks, locking, scoring, waivers and playoffs.
 * Returns the same object when nothing was due, so callers can skip saving.
 */
export function advance(prev: League, real: number, market: Market): Outcome {
  const r = new Run(structuredClone(prev), leagueNow(prev, real), real, market);
  let moved = false;
  // Bounded, so that a mistake can never hang a request.
  for (let i = 0; i < 500; i++) {
    if (!(runDraft(r) || runTrades(r) || runWeek(r))) break;
    moved = true;
  }
  return moved ? { league: r.s, notices: r.notices } : { league: prev, notices: [] };
}

// ------------------------------------------------------------------ commands

function checkLineup(roster: string[], lineup: Lineup): Lineup {
  const longs = [...new Set(lineup.longs)];
  const all = lineup.short ? [...longs, lineup.short] : longs;
  if (all.some((x) => !roster.includes(x)))
    throw new RuleError('You can only play your own stocks.');
  if (lineup.short && longs.includes(lineup.short))
    throw new RuleError('A stock cannot be both long and short.');
  if (lineup.captain && !longs.includes(lineup.captain))
    throw new RuleError('Your captain must be one of your five starters.');
  return { longs, captain: lineup.captain, short: lineup.short };
}

/** Apply one manager's command. Call `advance` first, so rules are judged at the right time. */
export function applyCommand(
  prev: League,
  userId: string,
  command: LeagueCommand,
  real: number,
  market: Market,
): Outcome {
  const s = structuredClone(prev);
  const r = new Run(s, leagueNow(s, real), real, market);
  const me = s.teams.find((t) => t.id === userId);
  if (!me) throw new RuleError('You are not part of this league.');
  const done = (): Outcome => ({ league: s, notices: r.notices });
  const commissioner = () => {
    if (s.commissionerId !== userId) throw new RuleError('Only the commissioner can do that.');
  };
  const during = (...phases: League['phase'][]) => {
    if (!phases.includes(s.phase)) throw new RuleError('That is not possible right now.');
  };

  switch (command.type) {
    case 'editTeam': {
      const others = s.teams.filter((t) => t !== me);
      if (others.some((t) => t.name.toLowerCase() === command.name.toLowerCase()))
        throw new RuleError('Another team already has that name.');
      if (others.some((t) => t.kit === command.kit))
        throw new RuleError('Another team already wears those colours.');
      me.name = command.name;
      me.kit = command.kit;
      return done();
    }

    case 'addBot':
      commissioner();
      during('lobby');
      if (s.teams.length >= MAX_TEAMS) throw new RuleError('The league is full.');
      addBot(s);
      return done();

    case 'removeTeam':
      commissioner();
      during('lobby');
      if (command.team === userId) throw new RuleError('The commissioner has to stay.');
      s.teams = s.teams.filter((t) => t.id !== command.team);
      return done();

    case 'updateSettings':
      commissioner();
      if (s.phase !== 'lobby') s.settings.name = command.settings.name;
      else if (command.settings.market !== s.settings.market)
        throw new RuleError('A league cannot switch between the live and sandbox markets.');
      else s.settings = command.settings;
      return done();

    case 'startDraft': {
      commissioner();
      during('lobby');
      if (s.teams.length < 2 && !s.teams.some((t) => t.bot)) addBot(s);
      while (s.teams.length < MIN_TEAMS || s.teams.length % 2 === 1) addBot(s);
      const last = s.schedule.length > 0 ? standings(s).map((row) => row.team) : [];
      const order = s.teams.map((t) => t.id);
      for (let i = order.length - 1; i > 0; i--) {
        const j = Math.floor(r.random() * (i + 1));
        [order[i], order[j]] = [order[j]!, order[i]!];
      }
      // From the second season on, last season's worst team picks first.
      if (last.length > 0) order.sort((a, b) => last.indexOf(b) - last.indexOf(a));
      s.phase = 'draft';
      s.schedule = [];
      s.rosters = Object.fromEntries(order.map((id) => [id, []]));
      s.lineups = {};
      s.draft = { order, picks: [], deadline: 0 };
      startClock(r, real + 5_000);
      r.post('league', null, `The season ${s.season} draft is under way.`);
      r.everyone('draft', `The ${s.settings.name} draft has started.`);
      return done();
    }

    case 'pick':
      during('draft');
      if (onTheClock(s) !== userId) throw new RuleError('It is not your pick yet.');
      if (!tradable(r, command.symbol)) throw new RuleError('That stock is not available here.');
      if (takenSymbols(s).has(command.symbol))
        throw new RuleError(`${command.symbol} has already been taken.`);
      makePick(r, command.symbol, false, real);
      return done();

    case 'setQueue':
      during('lobby', 'draft');
      s.queues[userId] = [...new Set(command.symbols)].filter((x) => findStock(x));
      return done();

    case 'setAutopilot':
      during('lobby', 'draft');
      s.autopilot = s.autopilot.filter((id) => id !== userId);
      if (command.on) s.autopilot.push(userId);
      if (s.draft && onTheClock(s) === userId) startClock(r, real);
      return done();

    case 'setLineup':
      during('season');
      s.lineups[userId] = checkLineup(s.rosters[userId]!, command);
      return done();

    case 'claim': {
      during('season');
      const { add, drop } = command;
      if (!tradable(r, add)) throw new RuleError('That stock is not available here.');
      if (takenSymbols(s).has(add)) throw new RuleError(`${add} is on another team.`);
      if (!s.rosters[userId]!.includes(drop))
        throw new RuleError('Choose one of your own to drop.');
      if (s.week!.status === 'open') {
        swapPlayer(r, userId, add, drop);
        r.post('move', userId, `sign ${add} and drop ${drop}`);
      } else {
        const mine = s.claims.filter((c) => c.team === userId);
        if (mine.length >= 5) throw new RuleError('You can have five claims waiting at a time.');
        if (mine.some((c) => c.add === add && c.drop === drop))
          throw new RuleError('You have already made that claim.');
        s.claims.push({ id: s.nextId++, team: userId, add, drop });
      }
      return done();
    }

    case 'cancelClaim':
      s.claims = s.claims.filter((c) => !(c.id === command.id && c.team === userId));
      return done();

    case 'proposeTrade': {
      during('season');
      const { to } = command;
      const [give, get] = [[...new Set(command.give)], [...new Set(command.get)]];
      if (to === userId || !s.teams.some((t) => t.id === to))
        throw new RuleError('Choose another team.');
      if (give.length !== get.length)
        throw new RuleError('Trade the same number of stocks each way.');
      if (give.some((x) => !s.rosters[userId]!.includes(x)))
        throw new RuleError('You can only offer your own stocks.');
      if (get.some((x) => !s.rosters[to]!.includes(x)))
        throw new RuleError(`${r.name(to)} no longer has one of those.`);
      if (s.trades.filter((t) => t.status === 'open' && t.from === userId).length >= 5)
        throw new RuleError('You already have five open offers.');
      const id = s.nextId++;
      s.trades.push({
        id,
        from: userId,
        to,
        give,
        get,
        note: command.note,
        status: 'open',
        at: real,
      });
      if (s.trades.length > 100) s.trades.shift();
      r.tell([to], 'trade', `${me.name} offer you ${give.join(', ')} for ${get.join(', ')}.`);
      return done();
    }

    case 'answerTrade': {
      during('season');
      const trade = s.trades.find((t) => t.id === command.id && t.to === userId);
      if (trade?.status !== 'open') throw new RuleError('That offer is no longer open.');
      if (command.accept) completeTrade(r, trade.id);
      else {
        trade.status = 'declined';
        r.tell([trade.from], 'trade', `${me.name} turned down your trade.`);
      }
      return done();
    }

    case 'withdrawTrade': {
      const trade = s.trades.find((t) => t.id === command.id && t.from === userId);
      if (trade?.status !== 'open') throw new RuleError('That offer is no longer open.');
      trade.status = 'withdrawn';
      return done();
    }

    case 'say':
      r.post('chat', userId, command.text);
      return done();

    case 'react': {
      const item = s.feed.find((f) => f.id === command.id);
      if (!item) throw new RuleError('That message is gone.');
      const who = item.reactions[command.emoji] ?? [];
      const next = who.includes(userId) ? who.filter((x) => x !== userId) : [...who, userId];
      if (next.length > 0) item.reactions[command.emoji] = next;
      else delete item.reactions[command.emoji];
      return done();
    }

    case 'fastForward': {
      commissioner();
      during('season');
      if (!s.sandbox) throw new RuleError('A live league runs at the speed of the real market.');
      const { week } = s;
      const evening = closeAt(week!.last) + 2 * SETTLE_DELAY_MS;
      const today = currentSession(s.sandbox.now);
      if (week!.status === 'open') s.sandbox.now = noon(week!.first);
      else if (command.to === 'week' || today >= week!.last) s.sandbox.now = evening;
      else s.sandbox.now = noon(nextTradingDay(today));
      return done();
    }

    case 'newSeason':
      commissioner();
      during('finished');
      s.season += 1;
      s.phase = 'lobby';
      s.draft = null;
      s.queues = {};
      s.autopilot = [];
      s.rosters = {};
      s.lineups = {};
      s.trades = [];
      s.claims = [];
      return done();
  }
}

function addBot(s: League): void {
  const used = new Set(s.teams.map((t) => t.name));
  const bot = BOT_TEAMS.find((b) => !used.has(b.name)) ?? BOT_TEAMS[0];
  const numbers = s.teams.filter((t) => t.bot).map((t) => Number(t.id.slice(4)));
  const id = `bot-${Math.max(0, ...numbers) + 1}`;
  s.teams.push({ id, ...bot, bot: true, kit: freeKit(s) });
}
