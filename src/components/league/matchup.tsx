'use client';

import type { Score } from '@/game/league/state';
import { closeAt, currentSession, openAt } from '@/game/market/calendar';
import { getStock } from '@/game/market/universe';
import { marketDate, points, roundName } from '@/lib/format';
import { Change } from '../change';
import { When } from '../when';
import { useLeagueContext } from './context';
import { ScoreBug } from './score-bug';

export function Lines({ score, right = false }: { score: Score; right?: boolean }) {
  const { openStock } = useLeagueContext();
  const roles = { captain: 'Captain, counts double', long: 'Starter', short: 'Short' };
  return (
    <ul className="rows">
      {score.lines.map((l) => (
        <li key={l.symbol}>
          <button
            type="button"
            onClick={() => openStock(l.symbol)}
            className={`group flex w-full items-center gap-2 py-2 text-left sm:gap-4 ${right ? 'flex-row-reverse text-right' : ''}`}
          >
            <span className="min-w-0 flex-1">
              <span className="font-display text-xl leading-none font-extrabold group-hover:text-brand sm:text-2xl">
                {l.symbol}
              </span>
              <span className="hidden truncate text-[0.94rem] text-dim sm:block">
                {getStock(l.symbol).name}
              </span>
              <span
                className={`block text-[0.88rem] leading-tight ${l.role === 'long' ? 'text-dim' : 'font-bold'}`}
              >
                <span className="sm:hidden">
                  {{ captain: 'Captain ×2', long: 'Starter', short: 'Short' }[l.role]}
                </span>
                <span className="hidden sm:inline">{roles[l.role]}</span>
              </span>
              <span className="block text-[0.88rem] sm:hidden">
                <Change value={l.change} digits={1} />
              </span>
            </span>
            <span className="hidden sm:block">
              <Change value={l.change} />
            </span>
            <span className="score min-w-11 text-right text-2xl sm:min-w-16 sm:text-3xl">
              {points(l.points)}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function SandboxControls() {
  const { view, send, busy, isCommissioner } = useLeagueContext();
  if (view.sandboxNow === null || !view.week) return null;
  const today = currentSession(view.sandboxNow);
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 bg-wash px-4 py-3">
      <p>
        Sandbox date: <b>{marketDate(today, true)}</b>
      </p>
      {isCommissioner ? (
        <div className="flex flex-wrap gap-2">
          {view.week.status === 'open' ? (
            <button
              className="btn btn-primary"
              disabled={busy}
              onClick={() => void send({ type: 'fastForward', to: 'day' })}
            >
              Lock lineups and start the week
            </button>
          ) : (
            <>
              <button
                className="btn btn-primary"
                disabled={busy}
                onClick={() => void send({ type: 'fastForward', to: 'day' })}
              >
                Next day
              </button>
              <button
                className="btn bg-paper"
                disabled={busy}
                onClick={() => void send({ type: 'fastForward', to: 'week' })}
              >
                Finish the week
              </button>
            </>
          )}
        </div>
      ) : (
        <p className="text-dim">The commissioner moves the days forward.</p>
      )}
    </div>
  );
}

function News() {
  const { board, owner, team, openStock, you } = useLeagueContext();
  const items = [...board.news].sort(
    (a, b) => Number(owner.has(b.symbol)) - Number(owner.has(a.symbol)),
  );
  if (items.length === 0) return null;
  return (
    <section>
      <h2 className="text-3xl">Market news</h2>
      <ul className="rows mt-2">
        {items.slice(0, 8).map((n) => {
          const holder = owner.get(n.symbol);
          return (
            <li key={`${n.symbol}${n.date}`} className="flex gap-3 py-2.5">
              <span className="w-14 shrink-0 text-[0.94rem] text-dim">{marketDate(n.date)}</span>
              <p>
                {n.headline}{' '}
                <button type="button" className="link" onClick={() => openStock(n.symbol)}>
                  {n.symbol}
                </button>
                {holder && (
                  <span className="text-dim">
                    {' '}
                    · {holder === you ? 'your team' : team(holder).name}
                  </span>
                )}
              </p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function RecapCard({ index = -1 }: { index?: number }) {
  const { view } = useLeagueContext();
  const recap = view.recaps.at(index);
  if (!recap) return null;
  const { weeks, playoffTeams } = view.settings;
  return (
    <article className="on-colour bg-deep p-5 text-white sm:p-7">
      <p className="font-bold text-flash">
        {roundName(recap.round, weeks, playoffTeams)} recap
        {recap.season !== view.season && `, season ${recap.season}`}
      </p>
      <h2 className="mt-1 text-4xl sm:text-5xl">{recap.headline}</h2>
      <div className="mt-3 max-w-prose space-y-2 text-[1.05rem]">
        {recap.body.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </div>
    </article>
  );
}

export function MatchupTab({ onLineup }: { onLineup: () => void }) {
  const { view, board, you, team } = useLeagueContext();
  const { week } = view;
  if (!week) return null;
  const games = view.schedule.filter((m) => m.round === week.round);
  const mine = games.find((m) => m.home === you || m.away === you);
  const others = games.filter((m) => m !== mine);
  const live = week.status === 'live';
  const scoreOf = (home: string, away: string) =>
    live ? { home: board.scores[home]?.total ?? 0, away: board.scores[away]?.total ?? 0 } : null;
  const title = roundName(week.round, view.settings.weeks, view.settings.playoffTeams);

  return (
    <div className="space-y-9">
      <SandboxControls />
      <section>
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-6">
          <h2 className="text-4xl">
            {title}
            {live && (
              <span className="ml-3 inline-block bg-down px-2.5 py-0.5 align-middle text-xl text-white">
                Live
              </span>
            )}
          </h2>
          <p className="text-dim">
            {marketDate(week.first)} to {marketDate(week.last)}
            {view.sandboxNow === null && (
              <>
                {live ? ', final after ' : '. Lineups lock '}
                <When at={live ? closeAt(week.last) : openAt(week.first)} />
              </>
            )}
          </p>
        </div>
        {mine ? (
          <>
            <ScoreBug
              large
              home={team(mine.home)}
              away={team(mine.away)}
              score={scoreOf(mine.home, mine.away)}
              you={you}
            />
            {live ? (
              <div className="mt-3 grid grid-cols-2 gap-4 sm:gap-10">
                {board.scores[mine.home] && <Lines score={board.scores[mine.home]!} />}
                {board.scores[mine.away] && <Lines score={board.scores[mine.away]!} right />}
              </div>
            ) : (
              <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3">
                <button type="button" className="btn btn-primary" onClick={onLineup}>
                  Set your lineup
                </button>
                <p className="max-w-prose text-dim">
                  You can change it until the week starts. Your rival’s stays hidden until then.
                </p>
              </div>
            )}
            {live && !board.open && view.sandboxNow === null && (
              <p className="mt-3 text-dim">
                The market is closed. Scores move again when it opens.
              </p>
            )}
          </>
        ) : (
          <p className="bg-wash px-4 py-5 text-lg">
            Your season is over, but the playoffs go on below.
          </p>
        )}
      </section>
      {others.length > 0 && (
        <section>
          <h2 className="mb-3 text-3xl">Around the league</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {others.map((m) => (
              <div key={m.home}>
                {m.stage === 'third' && <p className="mb-1 text-dim">For third place</p>}
                <ScoreBug home={team(m.home)} away={team(m.away)} score={scoreOf(m.home, m.away)} />
              </div>
            ))}
          </div>
        </section>
      )}
      <RecapCard />
      <News />
    </div>
  );
}
