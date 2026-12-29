import {
  bigint,
  boolean,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  real,
  serial,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import type { League } from '@/game/league/state';
import type { Portfolio } from '@/game/practice/portfolio';

/**
 * Row-level security is on for every table with no policies, so Supabase's public API can
 * read nothing. Only this server, which connects directly, can touch the data.
 */
const created = timestamp('created_at', { withTimezone: true }).notNull().defaultNow();
const millis = (name: string) => bigint(name, { mode: 'number' });

export interface Progress {
  lessons: string[];
  /** Badge id to the time it was earned. */
  badges: Record<string, number>;
}

export const users = pgTable('users', {
  id: uuid('id').primaryKey(),
  name: text('name').notNull(),
  progress: jsonb('progress').$type<Progress>().notNull().default({ lessons: [], badges: {} }),
  createdAt: created,
}).enableRLS();

export const leagues = pgTable(
  'leagues',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    code: text('code').notNull().unique(),
    commissionerId: uuid('commissioner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    state: jsonb('state').$type<League>().notNull(),
    /** Goes up by one on every save. Saves that expected an older number are retried. */
    version: integer('version').notNull().default(1),
    /** When something next happens by itself: a pick, a lock or a final score. */
    dueAt: millis('due_at'),
    createdAt: created,
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('leagues_due_idx').on(t.dueAt)],
).enableRLS();

export const members = pgTable(
  'members',
  {
    leagueId: uuid('league_id')
      .notNull()
      .references(() => leagues.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: created,
  },
  (t) => [primaryKey({ columns: [t.leagueId, t.userId] }), index('members_user_idx').on(t.userId)],
).enableRLS();

export const portfolios = pgTable(
  'portfolios',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    market: text('market').$type<'live' | 'sandbox'>().notNull(),
    state: jsonb('state').$type<Portfolio>().notNull(),
    version: integer('version').notNull().default(1),
  },
  (t) => [primaryKey({ columns: [t.userId, t.market] })],
).enableRLS();

export const notifications = pgTable(
  'notifications',
  {
    id: serial('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    leagueId: uuid('league_id')
      .notNull()
      .references(() => leagues.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull(),
    text: text('text').notNull(),
    read: boolean('read').notNull().default(false),
    createdAt: created,
  },
  (t) => [index('notifications_user_idx').on(t.userId, t.id)],
).enableRLS();

export const pushSubscriptions = pgTable(
  'push_subscriptions',
  {
    endpoint: text('endpoint').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    p256dh: text('p256dh').notNull(),
    auth: text('auth').notNull(),
    createdAt: created,
  },
  (t) => [index('push_user_idx').on(t.userId)],
).enableRLS();

/** The latest price of each stock, shared by everyone. */
export const quotes = pgTable('quotes', {
  symbol: text('symbol').primaryKey(),
  price: doublePrecision('price').notNull(),
  previousClose: doublePrecision('previous_close').notNull(),
  at: millis('at').notNull(),
}).enableRLS();

export const dailyBars = pgTable(
  'daily_bars',
  {
    symbol: text('symbol').notNull(),
    date: date('date', { mode: 'string' }).notNull(),
    o: doublePrecision('o').notNull(),
    h: doublePrecision('h').notNull(),
    l: doublePrecision('l').notNull(),
    c: doublePrecision('c').notNull(),
    /** False while the day is running and its numbers come from the live feed. */
    final: boolean('final').notNull(),
  },
  (t) => [primaryKey({ columns: [t.symbol, t.date] }), index('daily_bars_date_idx').on(t.date)],
).enableRLS();

export const splits = pgTable('splits', {
  id: serial('id').primaryKey(),
  symbol: text('symbol').notNull(),
  ratio: real('ratio').notNull(),
  createdAt: created,
}).enableRLS();

/** Makes sure only one request at a time asks the price provider for something. */
export const marketSync = pgTable('market_sync', {
  key: text('key').primaryKey(),
  at: millis('at').notNull(),
  value: text('value'),
}).enableRLS();

export const rateLimits = pgTable(
  'rate_limits',
  {
    key: text('key').notNull(),
    window: millis('window').notNull(),
    count: integer('count').notNull(),
  },
  (t) => [primaryKey({ columns: [t.key, t.window] })],
).enableRLS();
