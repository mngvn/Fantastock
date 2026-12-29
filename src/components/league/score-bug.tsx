import type { Matchup, Team } from '@/game/league/state';
import { points } from '@/lib/format';
import { Crest, kitStyle } from '../team';

/** The scoreboard from the corner of a sports broadcast. */
export function ScoreBug({
  home,
  away,
  score,
  large = false,
  you,
}: {
  home: Team;
  away: Team;
  /** Null before the week has started. */
  score: { home: number; away: number } | null;
  large?: boolean;
  you?: string;
}) {
  const side = (team: Team, value: number | null, ahead: boolean, right: boolean) => (
    <div
      className={`flex min-w-0 flex-1 items-stretch ${right ? 'sm:flex-row-reverse' : ''}`}
      style={kitStyle(team.kit)}
    >
      <div
        className={`flex min-w-0 flex-1 items-center gap-3 px-3 sm:px-4 ${large ? 'py-3 sm:py-6' : 'py-2'} ${right ? 'sm:flex-row-reverse sm:text-right' : ''}`}
      >
        <Crest team={team} size={large ? 48 : 28} />
        <div className="min-w-0">
          <p
            className={`truncate font-display leading-[1.05] font-extrabold ${large ? 'text-[1.7rem] sm:text-5xl' : 'text-2xl'}`}
          >
            {team.name}
          </p>
          {large && <p className="truncate">{team.id === you ? 'You' : team.manager}</p>}
        </div>
      </div>
      <div
        className={`score grid place-items-center bg-ink text-white ${large ? 'min-w-24 px-3 text-5xl sm:min-w-36 sm:text-7xl' : 'min-w-18 px-2 text-3xl'} ${value !== null && !ahead ? 'text-white/65' : ''}`}
      >
        {value === null ? '–' : points(value)}
      </div>
    </div>
  );
  const [h, a] = [score?.home ?? null, score?.away ?? null];
  return (
    <div
      className={`flex flex-col gap-0.5 overflow-hidden ${large ? 'sm:flex-row sm:gap-1' : ''}`}
      role="group"
      aria-label={
        score
          ? `${home.name} ${points(score.home)}, ${away.name} ${points(score.away)}`
          : `${home.name} against ${away.name}`
      }
    >
      {side(home, h, (h ?? 0) >= (a ?? 0), false)}
      {side(away, a, (a ?? 0) >= (h ?? 0), large)}
    </div>
  );
}

export const totals = (m: Matchup): { home: number; away: number } | null =>
  m.result && { home: m.result.home.total, away: m.result.away.total };
