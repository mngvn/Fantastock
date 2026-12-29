import { START_CENTS, type Portfolio } from '../practice/portfolio';
import { getStock } from '../market/universe';
import { LESSONS } from './lessons';

/** What a person has done, gathered from across the app. */
export interface Facts {
  portfolios: Portfolio[];
  lessons: string[];
  titles: number;
  leagues: number;
  bestWeek: number;
}

export interface Badge {
  id: string;
  name: string;
  how: string;
  earned: (facts: Facts) => boolean;
}

const some = (test: (p: Portfolio) => boolean) => (f: Facts) => f.portfolios.some(test);
const filled = (p: Portfolio) => p.trades.filter((t) => t.units > 0);
const value = (p: Portfolio) => p.history.at(-1)?.value ?? START_CENTS;

export const BADGES: Badge[] = [
  {
    id: 'first-trade',
    name: 'Opening bell',
    how: 'Make your first practice trade.',
    earned: some((p) => filled(p).length > 0),
  },
  {
    id: 'green',
    name: 'In the green',
    how: 'Sell a practice holding for a profit.',
    earned: some((p) => p.trades.some((t) => (t.gainCents ?? 0) > 0)),
  },
  {
    id: 'spread',
    name: 'Well spread',
    how: 'Hold practice stocks from five sectors at once.',
    earned: some((p) => new Set(Object.keys(p.positions).map((s) => getStock(s).sector)).size >= 5),
  },
  {
    id: 'month',
    name: 'Steady hands',
    how: 'Keep a practice portfolio for 21 trading days.',
    earned: some((p) => p.history.length >= 21 && filled(p).length > 0),
  },
  {
    id: 'beat-index',
    name: 'Market beater',
    how: 'Be ahead of the S&P 500 after 21 trading days.',
    earned: some((p) => p.history.length >= 21 && value(p) > p.history.at(-1)!.index),
  },
  {
    id: 'plus-ten',
    name: 'Double digits',
    how: 'Grow a practice portfolio by 10%.',
    earned: some((p) => value(p) >= START_CENTS * 1.1),
  },
  {
    id: 'student',
    name: 'Student of the game',
    how: 'Finish three lessons.',
    earned: (f) => f.lessons.length >= 3,
  },
  {
    id: 'graduate',
    name: 'Graduate',
    how: 'Finish every lesson.',
    earned: (f) => LESSONS.every((l) => f.lessons.includes(l.id)),
  },
  {
    id: 'manager',
    name: 'Team manager',
    how: 'Join or start a league.',
    earned: (f) => f.leagues > 0,
  },
  {
    id: 'big-week',
    name: 'Big week',
    how: 'Score 20 points or more in a league week.',
    earned: (f) => f.bestWeek >= 20,
  },
  {
    id: 'champion',
    name: 'Champion',
    how: 'Win a league.',
    earned: (f) => f.titles > 0,
  },
];
