import { getStock } from '../market/universe';
import { standings } from './scoring';
import { teamOf, type League, type Recap } from './state';

const points = (n: number): string => n.toFixed(1);

/** The weekly write-up, assembled from what actually happened. */
export function writeRecap(league: League, round: number): Recap {
  const games = league.schedule.filter((m) => m.round === round && m.result);
  const name = (id: string) => teamOf(league, id).name;
  const sides = games.flatMap((m) => [
    { team: m.home, score: m.result!.home },
    { team: m.away, score: m.result!.away },
  ]);
  const margin = (m: (typeof games)[number]) =>
    Math.abs(m.result!.home.total - m.result!.away.total);
  const winners = (m: (typeof games)[number]) => {
    const homeWon = m.result!.winner === m.home;
    return homeWon ? [m.home, m.away] : [m.away, m.home];
  };

  const final = games.find((m) => m.stage === 'final');
  const top = sides.reduce((a, b) => (b.score.total > a.score.total ? b : a));
  const low = sides.reduce((a, b) => (b.score.total < a.score.total ? b : a));
  const closest = games.reduce((a, b) => (margin(b) < margin(a) ? b : a));
  const widest = games.reduce((a, b) => (margin(b) > margin(a) ? b : a));
  const lines = sides.flatMap((s) => s.score.lines.map((l) => ({ ...l, team: s.team })));
  const star = lines.reduce((a, b) => (b.points > a.points ? b : a));
  const flop = lines.reduce((a, b) => (b.points < a.points ? b : a));
  const role = { long: '', captain: ' as captain', short: ' as a short' };
  const describe = (l: (typeof lines)[number]) =>
    `${getStock(l.symbol).name} (${l.symbol})${role[l.role]}`;

  const body: string[] = [];
  let headline: string;
  if (final) {
    const [won, lost] = winners(final);
    headline = `${name(won!)} are champions`;
    body.push(
      `${name(won!)} beat ${name(lost!)} by ${points(margin(final))} points to take the title.`,
    );
  } else if (margin(closest) < 1.5) {
    const [won, lost] = winners(closest);
    headline =
      closest.result!.winner === null
        ? `${name(closest.home)} and ${name(closest.away)} cannot be separated`
        : `${name(won!)} squeak past ${name(lost!)}`;
  } else if (margin(widest) > 15) {
    const [won, lost] = winners(widest);
    headline = `${name(won!)} flatten ${name(lost!)}`;
  } else {
    headline = `${name(top.team)} set the pace`;
  }

  body.push(
    `${name(top.team)} had the best week with ${points(top.score.total)} points. ${name(low.team)} had the hardest, with ${points(low.score.total)}.`,
  );
  if (star.points > 0)
    body.push(
      `Pick of the week: ${describe(star)} earned ${name(star.team)} ${points(star.points)} points.`,
    );
  if (flop.points < 0)
    body.push(`${describe(flop)} cost ${name(flop.team)} ${points(-flop.points)}.`);
  const table = standings(league);
  if (games.some((m) => m.stage === 'regular')) {
    const leader = table[0]!;
    body.push(
      `${name(leader.team)} lead the table at ${leader.wins} and ${leader.losses}${leader.streak >= 3 ? `, on a run of ${leader.streak} wins` : ''}.`,
    );
  }
  return { season: league.season, round, headline, body };
}
