'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { standings } from '@/game/league/scoring';
import type { Matchup } from '@/game/league/state';
import { getStock } from '@/game/market/universe';
import { api } from '@/lib/api';
import { points, roundName } from '@/lib/format';
import { TeamName } from '../team';
import { Dialog, ErrorNote, useAction } from '../ui';
import { useLeagueContext } from './context';
import { PickBoard } from './draft-room';
import { Invite, SettingsButton } from './lobby';
import { Lines, RecapCard } from './matchup';
import { ScoreBug, totals } from './score-bug';

function Table({ onTeam }: { onTeam: (id: string) => void }) {
  const { view, team, you } = useLeagueContext();
  const rows = standings(view);
  return (
    <table className="w-full text-left">
      <thead className="text-dim">
        <tr>
          <th className="w-8 py-2 font-normal">
            <span className="sr-only">Place</span>
          </th>
          <th className="py-2 font-normal">Team</th>
          <th className="px-2 py-2 text-right font-normal">Record</th>
          <th className="py-2 pl-2 text-right font-normal">Points</th>
          <th className="hidden py-2 pl-4 text-right font-normal sm:table-cell">Against</th>
          <th className="hidden py-2 pl-4 text-right font-normal sm:table-cell">Streak</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr
            key={r.team}
            className={`border-t ${i === view.settings.playoffTeams ? 'border-t-2 border-ink' : 'border-line'} ${r.team === you ? 'bg-flash/25' : ''}`}
          >
            <td className="score pr-3 pl-2 text-2xl">{i + 1}</td>
            <td className="w-full max-w-0 py-2">
              <button
                type="button"
                className="block w-full text-left"
                onClick={() => onTeam(r.team)}
              >
                <TeamName team={team(r.team)} you={r.team === you} />
              </button>
            </td>
            <td className="num px-2 text-right whitespace-nowrap">
              {r.wins}–{r.losses}
              {r.ties > 0 && `–${r.ties}`}
            </td>
            <td className="num pr-1 pl-2 text-right font-bold">{points(r.pointsFor)}</td>
            <td className="num hidden pl-4 text-right sm:table-cell">{points(r.pointsAgainst)}</td>
            <td className="hidden pr-1 pl-4 text-right whitespace-nowrap sm:table-cell">
              {r.streak === 0 ? '–' : `${Math.abs(r.streak)} ${r.streak > 0 ? 'won' : 'lost'}`}
            </td>
          </tr>
        ))}
      </tbody>
      <caption className="caption-bottom pt-2 text-left text-dim">
        The top {view.settings.playoffTeams === 2 ? 'two' : 'four'} reach the playoffs. Ties are
        split by points scored.
      </caption>
    </table>
  );
}

function RosterDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const { view, team, you, openStock, openTrade } = useLeagueContext();
  return (
    <Dialog title={team(id).name} onClose={onClose}>
      <ul className="rows">
        {(view.rosters[id] ?? []).map((s) => (
          <li key={s}>
            <button
              type="button"
              className="w-full py-2 text-left hover:text-brand"
              onClick={() => openStock(s)}
            >
              <span className="font-display text-2xl font-extrabold">{s}</span>{' '}
              <span className="text-dim">{getStock(s).name}</span>
            </button>
          </li>
        ))}
      </ul>
      {id !== you && view.phase === 'season' && (
        <button
          type="button"
          className="btn btn-primary mt-4"
          onClick={() => {
            onClose();
            openTrade(id);
          }}
        >
          Offer a trade
        </button>
      )}
    </Dialog>
  );
}

function Results() {
  const { view, team } = useLeagueContext();
  const [open, setOpen] = useState<Matchup | null>(null);
  const { weeks, playoffTeams } = view.settings;
  const current = view.week?.round ?? 0;
  const rounds = [...new Set(view.schedule.map((m) => m.round))];
  const [round, setRound] = useState(Math.max(1, current > 1 ? current - 1 : (rounds.at(-1) ?? 1)));
  const games = view.schedule.filter((m) => m.round === round);
  return (
    <section>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-3xl">Schedule and results</h2>
        <select
          className="field w-auto"
          aria-label="Round"
          value={round}
          onChange={(e) => setRound(Number(e.target.value))}
        >
          {rounds.map((r) => (
            <option key={r} value={r}>
              {roundName(r, weeks, playoffTeams)}
            </option>
          ))}
        </select>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {games.map((m) => (
          <div key={m.home}>
            <ScoreBug home={team(m.home)} away={team(m.away)} score={totals(m)} />
            {m.result && (
              <button type="button" className="link mt-1.5" onClick={() => setOpen(m)}>
                How it was scored
              </button>
            )}
          </div>
        ))}
      </div>
      {open?.result && (
        <Dialog
          title={roundName(open.round, weeks, playoffTeams)}
          onClose={() => setOpen(null)}
          wide
        >
          <ScoreBug home={team(open.home)} away={team(open.away)} score={totals(open)} />
          <div className="mt-3 grid grid-cols-2 gap-4 sm:gap-8">
            <Lines score={open.result.home} />
            <Lines score={open.result.away} right />
          </div>
        </Dialog>
      )}
    </section>
  );
}

function Cup() {
  return (
    <svg width="52" height="56" viewBox="0 0 52 56" aria-hidden className="shrink-0">
      <path
        d="M8 8H2v6c0 8 5 12 11 13M44 8h6v6c0 8-5 12-11 13"
        fill="none"
        stroke="#ffd60a"
        strokeWidth="4"
      />
      <path d="M10 3h32v17c0 11-7 17-16 17s-16-6-16-17z" fill="#ffd60a" />
      <path d="M32 3h10v17c0 9-5 15-12 16.5C34 32 35 26 35 20z" fill="#d9a900" />
      <path d="M23 36h6v9h-6z" fill="#d9a900" />
      <path d="M14 45h24v8H14z" fill="#ffd60a" />
    </svg>
  );
}

export function Trophies() {
  const { view } = useLeagueContext();
  if (view.honours.length === 0) return null;
  return (
    <section>
      <h2 className="mb-3 text-3xl">Trophy cabinet</h2>
      <ul className="grid gap-3 md:grid-cols-2">
        {[...view.honours].reverse().map((h) => (
          <li key={h.season} className="flex gap-5 bg-deep p-5 text-white">
            <Cup />
            <div>
              <p>Season {h.season}</p>
              <p className="font-display text-4xl leading-none font-extrabold">{h.champion}</p>
              <p className="mt-2">Runners-up: {h.runnerUp}</p>
              <p>
                Best week: {h.bestWeek.team}, {points(h.bestWeek.points)} points
              </p>
              <p>
                Pick of the season: {h.bestPick.symbol} for {h.bestPick.team},{' '}
                {points(h.bestPick.points)} points
              </p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function DeleteLeague() {
  const { snapshot } = useLeagueContext();
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const { busy, error, run } = useAction();
  if (!asking)
    return (
      <button type="button" className="btn btn-danger" onClick={() => setAsking(true)}>
        Delete league
      </button>
    );
  return (
    <div className="space-y-3">
      <p>This deletes the league and its history for everyone. It cannot be undone.</p>
      <div className="flex gap-2">
        <button type="button" className="btn" onClick={() => setAsking(false)}>
          Keep it
        </button>
        <button
          type="button"
          className="btn btn-danger"
          disabled={busy}
          onClick={() =>
            void run(async () => {
              await api(`leagues/${snapshot.id}`, 'DELETE');
              router.push('/');
              router.refresh();
            })
          }
        >
          Delete for everyone
        </button>
      </div>
      <ErrorNote>{error}</ErrorNote>
    </div>
  );
}

export function LeagueTab() {
  const { view, isCommissioner } = useLeagueContext();
  const [open, setOpen] = useState<string | null>(null);
  const [picks, setPicks] = useState(false);
  const older = view.recaps.length;
  const [recap, setRecap] = useState(older - 1);
  return (
    <div className="space-y-11">
      <section>
        <h2 className="mb-1 text-4xl">Standings</h2>
        <Table onTeam={setOpen} />
      </section>
      {view.schedule.length > 0 && <Results />}
      {older > 0 && (
        <section>
          <RecapCard index={recap} />
          {older > 1 && (
            <div className="mt-2 flex gap-2">
              <button className="btn" disabled={recap === 0} onClick={() => setRecap(recap - 1)}>
                Earlier recap
              </button>
              <button
                className="btn"
                disabled={recap >= older - 1}
                onClick={() => setRecap(recap + 1)}
              >
                Later recap
              </button>
            </div>
          )}
        </section>
      )}
      <Trophies />
      {view.draft && (
        <section className="space-y-3">
          <button type="button" className="btn" onClick={() => setPicks(!picks)}>
            {picks ? 'Hide the draft' : 'Look back at the draft'}
          </button>
          {picks && <PickBoard />}
        </section>
      )}
      {view.phase === 'lobby' && <Invite />}
      {isCommissioner && (
        <section className="flex flex-wrap items-start gap-3">
          <SettingsButton />
          <DeleteLeague />
        </section>
      )}
      {open && <RosterDialog id={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
