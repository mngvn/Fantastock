import { z } from 'zod';

export const LONGS = 5;
export const SHORTS = 1;
export const BENCH = 3;
export const ROSTER_SIZE = LONGS + SHORTS + BENCH;
export const MIN_TEAMS = 4;
export const MAX_TEAMS = 12;
export const REACTIONS = ['🔥', '😂', '📈', '📉', '🐻', '👏'] as const;

export const leagueSettingsSchema = z.object({
  name: z.string().trim().min(1).max(40),
  market: z.enum(['live', 'sandbox']),
  weeks: z.number().int().min(4).max(6),
  playoffTeams: z.union([z.literal(2), z.literal(4)]),
  pickSeconds: z.number().int().min(20).max(120),
});
export type LeagueSettings = z.infer<typeof leagueSettingsSchema>;

export const teamSchema = z.object({
  /** The manager's user id, or bot-1, bot-2 and so on. */
  id: z.string(),
  name: z.string(),
  manager: z.string(),
  bot: z.boolean(),
  /** Index into the list of team colours. */
  kit: z.number().int(),
});
export type Team = z.infer<typeof teamSchema>;

export const lineupSchema = z.object({
  longs: z.array(z.string()),
  /** One of the longs. Counts double. */
  captain: z.string().nullable(),
  /** Scores when the price falls. */
  short: z.string().nullable(),
});
export type Lineup = z.infer<typeof lineupSchema>;

const scoreLineSchema = z.object({
  symbol: z.string(),
  role: z.enum(['long', 'captain', 'short']),
  /** Price change over the week in percent. Null while no price is known. */
  change: z.number().nullable(),
  points: z.number(),
});
export const scoreSchema = z.object({ total: z.number(), lines: z.array(scoreLineSchema) });
export type Score = z.infer<typeof scoreSchema>;

const matchupSchema = z.object({
  round: z.number().int(),
  stage: z.enum(['regular', 'semifinal', 'final', 'third']),
  home: z.string(),
  away: z.string(),
  /** Set once the week is over. */
  result: z
    .object({ home: scoreSchema, away: scoreSchema, winner: z.string().nullable() })
    .nullable(),
});
export type Matchup = z.infer<typeof matchupSchema>;

const tradeSchema = z.object({
  id: z.number().int(),
  from: z.string(),
  to: z.string(),
  give: z.array(z.string()),
  get: z.array(z.string()),
  note: z.string(),
  status: z.enum(['open', 'accepted', 'declined', 'withdrawn', 'expired']),
  at: z.number(),
});
export type Trade = z.infer<typeof tradeSchema>;

const claimSchema = z.object({
  id: z.number().int(),
  team: z.string(),
  add: z.string(),
  drop: z.string(),
});
export type Claim = z.infer<typeof claimSchema>;

const feedSchema = z.object({
  id: z.number().int(),
  at: z.number(),
  kind: z.enum(['chat', 'move', 'trade', 'result', 'league']),
  team: z.string().nullable(),
  text: z.string(),
  reactions: z.record(z.string(), z.array(z.string())),
});
export type FeedItem = z.infer<typeof feedSchema>;

const recapSchema = z.object({
  season: z.number().int(),
  round: z.number().int(),
  headline: z.string(),
  body: z.array(z.string()),
});
export type Recap = z.infer<typeof recapSchema>;

const honourSchema = z.object({
  season: z.number().int(),
  champion: z.string(),
  runnerUp: z.string(),
  bestWeek: z.object({ team: z.string(), points: z.number(), round: z.number().int() }),
  bestPick: z.object({ team: z.string(), symbol: z.string(), points: z.number() }),
});
export type Honour = z.infer<typeof honourSchema>;

export const leagueSchema = z.object({
  schema: z.literal(1),
  settings: leagueSettingsSchema,
  commissionerId: z.string(),
  phase: z.enum(['lobby', 'draft', 'season', 'finished']),
  season: z.number().int(),
  teams: z.array(teamSchema),
  sandbox: z.object({ seed: z.number().int(), now: z.number() }).nullable(),
  draft: z
    .object({
      order: z.array(z.string()),
      picks: z.array(z.object({ team: z.string(), symbol: z.string(), auto: z.boolean() })),
      /** When the current pick is made automatically. */
      deadline: z.number(),
    })
    .nullable(),
  /** Stocks each manager wants next, in order. Private. */
  queues: z.record(z.string(), z.array(z.string())),
  autopilot: z.array(z.string()),
  rosters: z.record(z.string(), z.array(z.string())),
  lineups: z.record(z.string(), lineupSchema),
  week: z
    .object({
      round: z.number().int(),
      first: z.string(),
      last: z.string(),
      /** Open: lineups can change. Live: they are locked and scoring. */
      status: z.enum(['open', 'live']),
      /** Lineups as they were when the week started. */
      locked: z.record(z.string(), lineupSchema),
    })
    .nullable(),
  schedule: z.array(matchupSchema),
  /** Best claim first. A successful claim sends a team to the back. */
  waiverOrder: z.array(z.string()),
  claims: z.array(claimSchema),
  trades: z.array(tradeSchema),
  feed: z.array(feedSchema),
  recaps: z.array(recapSchema),
  honours: z.array(honourSchema),
  nextId: z.number().int(),
  rng: z.number().int(),
});
export type League = z.infer<typeof leagueSchema>;

/** What a browser receives: no random seeds, and nobody else's queue or claims. */
export type LeagueView = Omit<League, 'rng' | 'queues' | 'sandbox'> & {
  queue: string[];
  /** Pretend time in a sandbox league, otherwise null. */
  sandboxNow: number | null;
};

export function toView(league: League, teamId: string): LeagueView {
  const { queues, sandbox, ...rest } = league;
  const view: Partial<League> = rest;
  delete view.rng;
  return {
    ...rest,
    queue: queues[teamId] ?? [],
    // Rivals' lineups stay secret until the week locks them in.
    lineups: league.lineups[teamId] ? { [teamId]: league.lineups[teamId] } : {},
    sandboxNow: sandbox?.now ?? null,
    claims: league.claims.filter((c) => c.team === teamId),
    trades: league.trades.filter(
      (t) => t.status === 'accepted' || t.from === teamId || t.to === teamId,
    ),
  };
}

export const teamOf = (league: Pick<League, 'teams'>, id: string): Team => {
  const team = league.teams.find((t) => t.id === id);
  if (!team) throw new Error(`Unknown team: ${id}`);
  return team;
};
