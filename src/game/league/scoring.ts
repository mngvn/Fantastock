import { percentChange, type Market } from '../market/market';
import type { League, Lineup, Matchup, Score } from './state';

const round2 = (n: number): number => Math.round(n * 100) / 100;

/**
 * One point per percent. Prices are measured from the opening bell of the week's first day,
 * so nobody gains from news that broke before lineups locked.
 */
export function scoreLineup(
  lineup: Lineup,
  first: string,
  price: (symbol: string) => number | null,
  market: Market,
): Score {
  const line = (symbol: string, role: 'long' | 'captain' | 'short'): Score['lines'][number] => {
    const open = market.bar(symbol, first)?.o;
    const now = price(symbol);
    if (open === undefined || now === null) return { symbol, role, change: null, points: 0 };
    const change = round2(percentChange(open, now));
    const points = role === 'captain' ? change * 2 : role === 'short' ? -change : change;
    return { symbol, role, change, points: round2(points) + 0 };
  };
  const lines = lineup.longs.map((s) => line(s, s === lineup.captain ? 'captain' : 'long'));
  if (lineup.short) lines.push(line(lineup.short, 'short'));
  return { total: round2(lines.reduce((sum, l) => sum + l.points, 0)) + 0, lines };
}

type WithWeek = Pick<League, 'week'>;

/** The running score during a live week. */
export function liveScore(league: WithWeek, teamId: string, market: Market): Score | null {
  const { week } = league;
  const lineup = week?.locked[teamId];
  if (!week || week.status !== 'live' || !lineup) return null;
  return scoreLineup(lineup, week.first, (s) => market.quote(s)?.price ?? null, market);
}

export function finalScore(league: WithWeek, teamId: string, market: Market): Score {
  const week = league.week!;
  return scoreLineup(
    week.locked[teamId]!,
    week.first,
    (s) => market.bar(s, week.last)?.c ?? null,
    market,
  );
}

export interface Standing {
  team: string;
  wins: number;
  losses: number;
  ties: number;
  pointsFor: number;
  pointsAgainst: number;
  /** Positive for a winning run, negative for a losing one. */
  streak: number;
}

/** Regular season table: most wins first, then most points scored. */
export function standings(league: Pick<League, 'teams' | 'schedule'>): Standing[] {
  const table = new Map<string, Standing>(
    league.teams.map((t) => [
      t.id,
      { team: t.id, wins: 0, losses: 0, ties: 0, pointsFor: 0, pointsAgainst: 0, streak: 0 },
    ]),
  );
  const add = (id: string, m: Matchup, own: number, other: number) => {
    const row = table.get(id);
    if (!row) return;
    row.pointsFor = round2(row.pointsFor + own);
    row.pointsAgainst = round2(row.pointsAgainst + other);
    const { winner } = m.result!;
    if (winner === null) {
      row.ties += 1;
      row.streak = 0;
    } else if (winner === id) {
      row.wins += 1;
      row.streak = Math.max(0, row.streak) + 1;
    } else {
      row.losses += 1;
      row.streak = Math.min(0, row.streak) - 1;
    }
  };
  for (const m of league.schedule) {
    if (!m.result || m.stage !== 'regular') continue;
    add(m.home, m, m.result.home.total, m.result.away.total);
    add(m.away, m, m.result.away.total, m.result.home.total);
  }
  const worth = (s: Standing) => s.wins + s.ties / 2;
  return [...table.values()].sort((a, b) => worth(b) - worth(a) || b.pointsFor - a.pointsFor);
}

/** Everyone meets everyone before anyone meets twice (the circle method). */
export function roundRobin(teams: string[], rounds: number): Matchup[] {
  const ring = [...teams];
  const result: Matchup[] = [];
  for (let round = 1; round <= rounds; round++) {
    for (let i = 0; i < ring.length / 2; i++) {
      const pair = [ring[i]!, ring[ring.length - 1 - i]!];
      if ((round + i) % 2 === 0) pair.reverse();
      result.push({ round, stage: 'regular', home: pair[0]!, away: pair[1]!, result: null });
    }
    ring.splice(1, 0, ring.pop()!);
  }
  return result;
}
