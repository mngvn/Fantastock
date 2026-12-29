import type { CSSProperties } from 'react';
import type { Team } from '@/game/league/state';
import { kitOf } from '@/lib/kits';

export const kitStyle = (kit: number): CSSProperties => ({
  background: kitOf(kit).shirt,
  color: kitOf(kit).text,
});

const initials = (name: string): string =>
  name
    .replace(/^(the|team)\s+/i, '')
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');

/** A crest in the team's colours, one of four cuts so that similar shirts still differ. */
export function Crest({ team, size = 36 }: { team: Pick<Team, 'name' | 'kit'>; size?: number }) {
  const kit = kitOf(team.kit);
  const shield = 'M4 3h32v21c0 8-8 12.5-16 15.5C12 36.5 4 32 4 24z';
  const cut = [
    'M4 3h9L36 28c-1 2-3 4.2-5 5.8L4 12z',
    'M4 3h32v7H4z',
    'M16 3h8v35l-4 1.5-4-1.5z',
    'M20 3h16v21c0 8-8 12.5-16 15.5z',
  ][team.kit % 4]!;
  return (
    <svg width={size} height={size} viewBox="0 0 40 41" aria-hidden className="shrink-0">
      <path d={shield} fill={kit.shirt} />
      <path d={cut} fill={kit.trim} />
      <path d={shield} fill="none" stroke="#fff" strokeWidth="2" />
      <text
        x="20"
        y="26"
        textAnchor="middle"
        fontFamily="var(--font-display)"
        fontWeight="900"
        fontSize="19"
        fill={kit.text}
        stroke={kit.shirt}
        strokeWidth="5"
        paintOrder="stroke"
      >
        {initials(team.name)}
      </text>
    </svg>
  );
}

export function TeamName({ team, you = false }: { team: Team; you?: boolean }) {
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <Crest team={team} size={30} />
      <span className="min-w-0">
        <span className="block truncate font-bold">{team.name}</span>
        <span className="block truncate text-[0.88rem] leading-tight text-dim">
          {you ? 'You' : team.manager}
          {team.bot && ' (computer)'}
        </span>
      </span>
    </span>
  );
}
