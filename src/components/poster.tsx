import { kitOf } from '@/lib/kits';
import { Crest } from './team';

const HOME = { name: 'Bear Necessities', kit: 6 };
const AWAY = { name: 'Moon Mission', kit: 3 };
const SIDES = [
  {
    team: HOME,
    total: '14.2',
    rows: [
      ['NVDA', 'Captain ×2', '+11.8'],
      ['KO', 'Starter', '+1.1'],
      ['PTON', 'Short', '+6.3'],
      ['TGT', 'Starter', '−5.0'],
    ],
  },
  {
    team: AWAY,
    total: '9.6',
    rows: [
      ['TSLA', 'Captain ×2', '+7.4'],
      ['LLY', 'Starter', '+3.9'],
      ['INTC', 'Short', '−2.6'],
      ['DIS', 'Starter', '+0.9'],
    ],
  },
];

/** An example matchup, drawn the way it looks on game day. */
export function Poster() {
  return (
    <figure
      className="flex flex-col"
      aria-label="Example matchup: Bear Necessities 14.2, Moon Mission 9.6"
    >
      <div aria-hidden className="flex flex-1">
        {SIDES.map(({ team, total, rows }, i) => {
          const kit = kitOf(team.kit);
          return (
            <div
              key={team.name}
              className={`relative flex flex-1 flex-col px-4 pt-6 pb-5 lg:pt-16 sm:px-7 sm:pt-9 ${i ? '-ml-9 pl-13 text-right sm:pl-20' : 'z-10 pr-11 sm:pr-14'}`}
              style={{
                background: kit.shirt,
                color: kit.text,
                clipPath: i ? undefined : 'polygon(0 0, 100% 0, calc(100% - 2.2rem) 100%, 0 100%)',
              }}
            >
              <div className={`flex ${i ? 'justify-end' : ''}`}>
                <Crest team={team} size={64} />
              </div>
              <p className="mt-3 font-display text-3xl leading-[0.95] font-extrabold sm:text-5xl">
                {team.name}
              </p>
              <p className="score mt-2 text-7xl font-black sm:text-9xl">{total}</p>
              <ul className="mt-4 space-y-2 border-t-2 border-current/25 pt-4">
                {rows.map(([symbol, role, points]) => (
                  <li
                    key={symbol}
                    className={`flex items-baseline justify-between gap-2 ${i ? 'flex-row-reverse' : ''}`}
                  >
                    <span>
                      <b className="font-display text-xl font-extrabold sm:text-2xl">{symbol}</b>
                      <span className="block text-[0.88rem] leading-tight opacity-85">{role}</span>
                    </span>
                    <span className="score text-2xl sm:text-3xl">{points}</span>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
      <figcaption className="bg-ink px-4 py-2 text-white">
        An example week. One percent is one point.
      </figcaption>
    </figure>
  );
}
