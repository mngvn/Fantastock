import 'server-only';
import { randomInt } from 'node:crypto';
import { and, desc, eq, lte, sql } from 'drizzle-orm';
import { after } from 'next/server';
import {
  advance,
  applyCommand,
  joinLeague,
  leagueNow,
  leagueSymbols,
  newLeague,
  nextDue,
  type LeagueCommand,
  type Notice,
} from '@/game/league/league';
import { liveScore, standings } from '@/game/league/scoring';
import {
  leagueSchema,
  toView,
  type League,
  type LeagueSettings,
  type LeagueView,
  type Score,
} from '@/game/league/state';
import { addDays, dateIn } from '@/game/market/calendar';
import type { Market } from '@/game/market/market';
import { sandboxMarket } from '@/game/market/sandbox';
import { findStock } from '@/game/market/universe';
import type { User } from './auth';
import { makeBoard, sandboxPriceHistory, type Board, type History } from './board';
import { db } from './db/client';
import { leagues, members } from './db/schema';
import { AppError } from './errors';
import { liveHistory, liveMarket, liveReady, refreshPrices } from './market-data';
import { deliver } from './notify';
import { announce } from './realtime';

const CODE_LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 6;
const MAX_LEAGUES = 20;
const SAVE_ATTEMPTS = 8;
const GONE = 'That league no longer exists.';

export interface Snapshot {
  id: string;
  code: string;
  version: number;
  you: string;
  view: LeagueView;
}

const newCode = (): string =>
  Array.from({ length: CODE_LENGTH }, () => CODE_LETTERS[randomInt(CODE_LETTERS.length)]).join('');

export async function createLeague(user: User, settings: LeagueSettings): Promise<string> {
  const database = await db();
  if (settings.market === 'live') {
    await refreshPrices();
    if (!(await liveReady()))
      throw new AppError(409, 'Live prices are not set up yet. Start a sandbox league instead.');
  }
  const mine = await database.$count(leagues, eq(leagues.commissionerId, user.id));
  if (mine >= MAX_LEAGUES)
    throw new AppError(409, 'You already run the maximum number of leagues. Delete one first.');
  const state = newLeague(settings, user, randomInt(2 ** 31));
  return database.transaction(async (tx) => {
    const [row] = await tx
      .insert(leagues)
      .values({ code: newCode(), commissionerId: user.id, name: settings.name, state })
      .returning({ id: leagues.id });
    await tx.insert(members).values({ leagueId: row!.id, userId: user.id });
    return row!.id;
  });
}

async function load(id: string) {
  const [row] = await (await db()).select().from(leagues).where(eq(leagues.id, id));
  if (!row) throw new AppError(404, GONE);
  return { ...row, state: leagueSchema.parse(row.state) };
}

/** Prices for a league: its own pretend market, or the real one from the database. */
async function marketFor(state: League, real: number, extra: string[] = []): Promise<Market> {
  if (state.sandbox) return sandboxMarket(state.sandbox.seed, state.sandbox.now);
  const start = state.week && state.week.first < dateIn(real) ? state.week.first : dateIn(real);
  return liveMarket(real, [...leagueSymbols(state), ...extra], addDays(start, -12));
}

interface Changed {
  state: League;
  version: number;
  code: string;
}

/**
 * Change a league. It is first brought up to the present, then changed, then saved only if
 * nobody else saved first; otherwise everything is worked out again from the newer state.
 */
async function change(
  id: string,
  apply?: (state: League, now: number, market: Market) => { league: League; notices: Notice[] },
): Promise<Changed> {
  const database = await db();
  for (let attempt = 0; attempt < SAVE_ATTEMPTS; attempt++) {
    const row = await load(id);
    const now = Date.now();
    const notices: Notice[] = [];
    let { state } = row;
    const step = (out: { league: League; notices: Notice[] }) => {
      state = out.league;
      notices.push(...out.notices);
    };
    step(advance(state, now, await marketFor(state, now)));
    let failure: unknown;
    if (apply) {
      try {
        step(apply(state, now, await marketFor(state, now)));
        // A command can make more things due, such as a computer team's turn or answer.
        step(advance(state, now, await marketFor(state, now)));
      } catch (error) {
        // The catching up still counts even when the command itself was refused.
        failure = error;
      }
    }
    if (state === row.state) {
      if (failure) throw failure;
      return { state, version: row.version, code: row.code };
    }
    const version = row.version + 1;
    const saved = await database
      .update(leagues)
      .set({
        state,
        version,
        name: state.settings.name,
        dueAt: nextDue(state),
        updatedAt: new Date(),
      })
      .where(and(eq(leagues.id, id), eq(leagues.version, row.version)))
      .returning({ id: leagues.id });
    if (saved.length === 0) continue;
    await announce(id, version);
    if (notices.length > 0) later(() => deliver(id, state.settings.name, notices));
    if (failure) throw failure;
    return { state, version, code: row.code };
  }
  throw new AppError(409, 'The league is busy. Please try again.');
}

/** Finish work after the response has been sent. Outside a request, just do it. */
function later(work: () => Promise<void>): void {
  const safe = () =>
    work().catch((error: unknown) => console.error('Background work failed', error));
  try {
    after(safe);
  } catch {
    void safe();
  }
}

const isMember = (state: League, userId: string): boolean =>
  state.teams.some((t) => t.id === userId);

function assertMember(state: League, userId: string): void {
  // The same answer as for a league that does not exist, so ids cannot be probed.
  if (!isMember(state, userId)) throw new AppError(404, GONE);
}

const toSnapshot = (id: string, { state, version, code }: Changed, userId: string): Snapshot => ({
  id,
  code,
  version,
  you: userId,
  view: toView(state, userId),
});

/** Returns null when the caller already has this version. Moves the league on if it is due. */
export async function getSnapshot(id: string, userId: string, since = 0): Promise<Snapshot | null> {
  if (since > 0) {
    const [row] = await (
      await db()
    )
      .select({ version: leagues.version, dueAt: leagues.dueAt })
      .from(leagues)
      .innerJoin(members, and(eq(members.leagueId, leagues.id), eq(members.userId, userId)))
      .where(eq(leagues.id, id));
    if (row?.version === since && (row.dueAt === null || row.dueAt > Date.now())) return null;
  }
  const row = await load(id);
  assertMember(row.state, userId);
  const latest = row.dueAt !== null && row.dueAt <= Date.now() ? await change(id) : row;
  return latest.version === since ? null : toSnapshot(id, latest, userId);
}

export async function command(id: string, user: User, cmd: LeagueCommand): Promise<Snapshot> {
  const changed = await change(id, (state, now, market) => {
    assertMember(state, user.id);
    return applyCommand(state, user.id, cmd, now, market);
  });
  return toSnapshot(id, changed, user.id);
}

export async function join(user: User, code: string): Promise<string> {
  const database = await db();
  const [row] = await database
    .select({ id: leagues.id })
    .from(leagues)
    .where(eq(leagues.code, code.trim().toUpperCase()));
  if (!row) throw new AppError(404, 'No league has that code.');
  await change(row.id, (state) => ({ league: joinLeague(state, user), notices: [] }));
  await database
    .insert(members)
    .values({ leagueId: row.id, userId: user.id })
    .onConflictDoNothing();
  return row.id;
}

export async function leagueByCode(code: string) {
  const [row] = await (
    await db()
  )
    .select({ name: leagues.name, state: leagues.state })
    .from(leagues)
    .where(eq(leagues.code, code.trim().toUpperCase()));
  return row
    ? { name: row.name, teams: row.state.teams.length, market: row.state.settings.market }
    : null;
}

export async function deleteLeague(id: string, user: User): Promise<void> {
  const gone = await (
    await db()
  )
    .delete(leagues)
    .where(and(eq(leagues.id, id), eq(leagues.commissionerId, user.id)))
    .returning({ id: leagues.id });
  if (gone.length === 0) throw new AppError(403, 'Only the commissioner can delete a league.');
}

async function mine(userId: string) {
  return (await db())
    .select({ id: leagues.id, name: leagues.name, state: leagues.state })
    .from(members)
    .innerJoin(leagues, eq(members.leagueId, leagues.id))
    .where(eq(members.userId, userId))
    .orderBy(desc(leagues.updatedAt));
}

export async function listLeagues(userId: string) {
  return (await mine(userId)).flatMap(({ id, name, state }) => {
    // Removed from the league before it started.
    if (!isMember(state, userId)) return [];
    const table = standings(state);
    const place = table.findIndex((r) => r.team === userId);
    const row = table[place]!;
    return [
      {
        id,
        name,
        phase: state.phase,
        season: state.season,
        round: state.week?.round ?? null,
        market: state.settings.market,
        weeks: state.settings.weeks,
        playoffTeams: state.settings.playoffTeams,
        teams: state.teams.length,
        team: state.teams.find((t) => t.id === userId)!,
        place: state.schedule.some((m) => m.result) ? place + 1 : null,
        record: `${row.wins}–${row.losses}${row.ties ? `–${row.ties}` : ''}`,
      },
    ];
  });
}
export type LeagueSummary = Awaited<ReturnType<typeof listLeagues>>[number];

/** What this person has achieved in leagues, for badges. */
export async function leagueFacts(userId: string) {
  const states = (await mine(userId)).map((r) => r.state).filter((s) => isMember(s, userId));
  const scores = states.flatMap((s) =>
    s.schedule.flatMap((m) =>
      m.result
        ? [m.home === userId ? m.result.home : m.away === userId ? m.result.away : null]
        : [],
    ),
  );
  return {
    leagues: states.length,
    titles: states.filter(
      (s) => s.schedule.find((m) => m.stage === 'final')?.result?.winner === userId,
    ).length,
    bestWeek: Math.max(0, ...scores.map((s) => s?.total ?? 0)),
  };
}

export interface LeagueBoard extends Board {
  /** Running scores of the week in progress. */
  scores: Record<string, Score>;
}

export async function getBoard(id: string, userId: string): Promise<LeagueBoard> {
  const { state } = await load(id);
  assertMember(state, userId);
  if (!state.sandbox) await refreshPrices();
  const market = await marketFor(state, Date.now());
  const scores: Record<string, Score> = {};
  for (const team of state.teams) {
    const score = liveScore(state, team.id, market);
    if (score) scores[team.id] = score;
  }
  return { ...(await makeBoard(market, state.sandbox?.seed ?? null)), scores };
}

export async function getHistory(id: string, userId: string, symbol: string): Promise<History> {
  if (!findStock(symbol)) throw new AppError(404, 'That stock is not available here.');
  const { state } = await load(id);
  assertMember(state, userId);
  const now = leagueNow(state, Date.now());
  if (state.sandbox) return sandboxPriceHistory(sandboxMarket(state.sandbox.seed, now), symbol);
  return liveHistory(symbol, addDays(dateIn(now), -365));
}

/** Move on every league with something due. Run on a schedule, for leagues nobody has open. */
export async function advanceDueLeagues(): Promise<number> {
  const due = await (
    await db()
  )
    .select({ id: leagues.id })
    .from(leagues)
    .where(lte(leagues.dueAt, Date.now()))
    .limit(500);
  for (const { id } of due) {
    try {
      await change(id);
    } catch (error) {
      console.error('Could not move a league on', id, error);
    }
  }
  return due.length;
}

export async function databaseReady(): Promise<void> {
  await (await db()).execute(sql`select 1`);
}
