'use client';

import { useState } from 'react';
import { RANKED } from '@/game/league/bots';
import { onTheClock } from '@/game/league/league';
import { ROSTER_SIZE } from '@/game/league/state';
import { getStock } from '@/game/market/universe';
import { StockTable } from '../stock-table';
import { Crest, kitStyle } from '../team';
import { useNow } from '../when';
import { useLeagueContext } from './context';

const slot = (order: string[], pick: number): string => {
  const place = pick % order.length;
  return order[Math.floor(pick / order.length) % 2 === 0 ? place : order.length - 1 - place]!;
};

function Clock({ deadline, mine }: { deadline: number; mine: boolean }) {
  const now = useNow(250);
  const left = now === null ? null : Math.max(0, Math.ceil((deadline - now) / 1000));
  return (
    <span
      role="timer"
      className={`score text-7xl sm:text-8xl ${mine && left !== null && left <= 10 ? 'animate-beat text-flash' : ''}`}
    >
      {left ?? '–'}
    </span>
  );
}

export function QueueEditor() {
  const { view, owner, send, busy, openStock } = useLeagueContext();
  const queue = view.queue.filter((s) => !owner.has(s));
  const save = (symbols: string[]) => void send({ type: 'setQueue', symbols });
  const move = (i: number, by: number) => {
    const next = [...queue];
    [next[i], next[i + by]] = [next[i + by]!, next[i]!];
    save(next);
  };
  if (queue.length === 0)
    return (
      <p className="text-dim">
        Add stocks you want. If your time runs out, the first one still free is picked for you.
      </p>
    );
  return (
    <ol className="rows">
      {queue.map((s, i) => (
        <li key={s} className="flex items-center gap-1 py-1.5">
          <button
            type="button"
            className="min-w-0 flex-1 text-left hover:text-brand"
            onClick={() => openStock(s)}
          >
            <span className="font-display text-xl font-extrabold">{s}</span>{' '}
            <span className="text-[0.94rem] text-dim">{getStock(s).name}</span>
          </button>
          {[-1, 1].map((by) => (
            <button
              key={by}
              type="button"
              className="btn btn-small w-10 px-0"
              aria-label={`Move ${s} ${by < 0 ? 'up' : 'down'}`}
              disabled={busy || i + by < 0 || i + by >= queue.length}
              onClick={() => move(i, by)}
            >
              <svg width="12" height="12" viewBox="0 0 10 10" aria-hidden>
                <path d={by < 0 ? 'M5 1l5 8H0z' : 'M5 9L0 1h10z'} fill="currentColor" />
              </svg>
            </button>
          ))}
          <button
            type="button"
            className="btn btn-small w-10 px-0"
            aria-label={`Remove ${s} from your queue`}
            disabled={busy}
            onClick={() => save(queue.filter((x) => x !== s))}
          >
            <svg width="12" height="12" viewBox="0 0 10 10" aria-hidden>
              <path d="M1 1l8 8M9 1L1 9" stroke="currentColor" strokeWidth="2" />
            </svg>
          </button>
        </li>
      ))}
    </ol>
  );
}

export function StockQueueButton({ symbol }: { symbol: string }) {
  const { view, send, busy } = useLeagueContext();
  const queued = view.queue.includes(symbol);
  return (
    <button
      type="button"
      className="btn btn-small min-w-20"
      disabled={busy}
      aria-pressed={queued}
      onClick={() =>
        void send({
          type: 'setQueue',
          symbols: queued ? view.queue.filter((s) => s !== symbol) : [...view.queue, symbol],
        })
      }
    >
      {queued ? 'Queued' : 'Queue'}
      <span className="sr-only"> {symbol}</span>
    </button>
  );
}

export function DraftRoom() {
  const { view, board, you, owner, team, send, busy, openStock } = useLeagueContext();
  const [showBoard, setShowBoard] = useState(false);
  /** On a phone there is room for one side at a time. */
  const [side, setSide] = useState<'stocks' | 'team'>('stocks');
  const draft = view.draft!;
  const { order, picks } = draft;
  const current = onTheClock(view)!;
  const mine = current === you;
  const total = order.length * ROSTER_SIZE;
  const auto = view.autopilot.includes(you);
  const roster = view.rosters[you] ?? [];
  let wait = 0;
  while (picks.length + wait < total && slot(order, picks.length + wait) !== you) wait++;
  const upcoming = Array.from({ length: Math.min(8, total - picks.length - 1) }, (_, i) =>
    slot(order, picks.length + 1 + i),
  );
  const last = picks.at(-1);

  return (
    <div className="space-y-7">
      <section
        className="on-colour -mx-4 px-4 py-5 sm:mx-0 sm:px-7"
        style={kitStyle(team(current).kit)}
      >
        <div className="flex items-center gap-4 sm:gap-6">
          <Crest team={team(current)} size={72} />
          <div className="min-w-0 flex-1" aria-live="polite">
            <p>
              Round {Math.floor(picks.length / order.length) + 1}, pick {picks.length + 1} of{' '}
              {total}
            </p>
            <h2 className="text-4xl sm:text-6xl">
              {mine ? 'You are on the clock' : `${team(current).name} to pick`}
            </h2>
            <p className="mt-1">
              {mine
                ? 'Choose a stock below.'
                : picks.length + wait < total
                  ? `Your turn comes in ${wait} ${wait === 1 ? 'pick' : 'picks'}.`
                  : 'Your team is complete.'}
            </p>
          </div>
          <Clock key={picks.length} deadline={draft.deadline} mine={mine} />
        </div>
      </section>

      <div className="flex items-center gap-4 relative overflow-x-auto pb-1">
        {last && (
          <p key={picks.length} className="shrink-0 animate-slide">
            <span className="text-dim">Last pick </span>
            <b>{last.symbol}</b>
            <span className="text-dim"> to {team(last.team).name}</span>
          </p>
        )}
        <span className="shrink-0 text-dim">Next</span>
        <ol className="flex shrink-0 gap-1.5" aria-label="Next to pick">
          {upcoming.map((id, i) => (
            <li key={i} className={id === you ? 'bg-flash' : ''}>
              <Crest team={team(id)} size={34} />
              <span className="sr-only">{team(id).name}</span>
            </li>
          ))}
        </ol>
      </div>

      <div role="group" aria-label="Show" className="grid grid-cols-2 lg:hidden">
        {(['stocks', 'team'] as const).map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={side === id}
            className={`min-h-11 font-bold ${side === id ? 'bg-ink text-white' : 'bg-wash'}`}
            onClick={() => setSide(id)}
          >
            {id === 'stocks' ? 'Stocks' : 'Your team and queue'}
          </button>
        ))}
      </div>
      <div className="grid items-start gap-9 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <section className={`lg:block ${side === 'stocks' ? '' : 'hidden'}`}>
          <h2 className="mb-3 text-3xl">Available stocks</h2>
          <StockTable
            board={board}
            order={RANKED}
            include={(s) => !owner.has(s)}
            onOpen={openStock}
            action={(s) =>
              mine ? (
                <button
                  type="button"
                  className="btn btn-primary btn-small min-w-20"
                  disabled={busy}
                  onClick={() => void send({ type: 'pick', symbol: s })}
                >
                  Draft<span className="sr-only"> {s}</span>
                </button>
              ) : (
                <StockQueueButton symbol={s} />
              )
            }
          />
        </section>
        <aside className={`space-y-7 lg:block ${side === 'team' ? '' : 'hidden'}`}>
          <section>
            <h2 className="text-3xl">
              Your team{' '}
              <span className="text-dim">
                {roster.length} of {ROSTER_SIZE}
              </span>
            </h2>
            <p className="mt-1 font-display text-2xl leading-tight font-extrabold">
              {roster.length ? (
                roster.join(', ')
              ) : (
                <span className="font-sans text-base font-normal text-dim">
                  You will play five, bet against one, and keep three on the bench.
                </span>
              )}
            </p>
          </section>
          <section>
            <h2 className="mb-1 text-3xl">Your queue</h2>
            <QueueEditor />
            <label className="mt-3 flex min-h-11 cursor-pointer items-center gap-2.5 font-bold">
              <input
                type="checkbox"
                className="size-5 accent-brand"
                checked={auto}
                disabled={busy}
                onChange={(e) => void send({ type: 'setAutopilot', on: e.target.checked })}
              />
              Pick for me
            </label>
          </section>
          <button type="button" className="btn w-full" onClick={() => setShowBoard(!showBoard)}>
            {showBoard ? 'Hide' : 'Show'} every pick
          </button>
        </aside>
      </div>
      {showBoard && <PickBoard />}
    </div>
  );
}

export function PickBoard() {
  const { view, team } = useLeagueContext();
  const { order, picks } = view.draft!;
  return (
    <div className="relative overflow-x-auto">
      <table className="w-full border-separate border-spacing-0.5 text-left">
        <thead>
          <tr>
            {order.map((id) => (
              <th key={id} className="min-w-24 px-2 py-1.5" style={kitStyle(team(id).kit)}>
                <span className="block max-w-32 truncate">{team(id).name}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: ROSTER_SIZE }, (_, round) => (
            <tr key={round}>
              {order.map((id, i) => {
                const place = round % 2 === 0 ? i : order.length - 1 - i;
                const pick = picks[round * order.length + place];
                return (
                  <td key={id} className="h-11 bg-wash px-2">
                    {pick && (
                      <span className="font-display text-xl font-extrabold">{pick.symbol}</span>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
