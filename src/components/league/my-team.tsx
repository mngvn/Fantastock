'use client';

import { useState } from 'react';
import { LONGS, type Lineup } from '@/game/league/state';
import { getStock } from '@/game/market/universe';
import { KITS } from '@/lib/kits';
import { Change } from '../change';
import { Crest } from '../team';
import { Dialog, ErrorNote, Field } from '../ui';
import { useLeagueContext } from './context';

type Role = 'captain' | 'start' | 'short' | 'bench';
const ROLES: { id: Role; name: string }[] = [
  { id: 'captain', name: 'Captain' },
  { id: 'start', name: 'Start' },
  { id: 'short', name: 'Short' },
  { id: 'bench', name: 'Bench' },
];

const roleOf = (lineup: Lineup, symbol: string): Role =>
  symbol === lineup.captain
    ? 'captain'
    : lineup.longs.includes(symbol)
      ? 'start'
      : symbol === lineup.short
        ? 'short'
        : 'bench';

/** Give one stock a new role, moving whoever had it. Null when there is no room. */
export function assign(lineup: Lineup, symbol: string, role: Role): Lineup | null {
  const longs = lineup.longs.filter((s) => s !== symbol);
  const captain = lineup.captain === symbol ? null : lineup.captain;
  const short = lineup.short === symbol ? null : lineup.short;
  if (role === 'bench') return { longs, captain, short };
  if (role === 'short') return { longs, captain, short: symbol };
  if (longs.length >= LONGS) return null;
  return { longs: [...longs, symbol], captain: role === 'captain' ? symbol : captain, short };
}

export function LineupEditor() {
  const { view, you, board, send, busy, openStock } = useLeagueContext();
  const [note, setNote] = useState<string | null>(null);
  const roster = view.rosters[you] ?? [];
  const lineup = view.lineups[you] ?? { longs: [], captain: null, short: null };
  const order: Role[] = ['captain', 'start', 'short', 'bench'];
  const rows = [...roster].sort(
    (a, b) => order.indexOf(roleOf(lineup, a)) - order.indexOf(roleOf(lineup, b)),
  );
  const missing = [
    lineup.longs.length < LONGS && `${LONGS - lineup.longs.length} more to start`,
    !lineup.captain && 'a captain',
    !lineup.short && 'a short',
  ].filter(Boolean);

  const choose = (symbol: string, role: Role) => {
    const next = assign(lineup, symbol, role);
    if (!next) {
      setNote(`You already start ${LONGS}. Bench one first, then start ${symbol}.`);
      return;
    }
    setNote(null);
    void send({ type: 'setLineup', ...next });
  };

  return (
    <section>
      <h2 className="text-4xl">Your lineup</h2>
      <p className="mt-1 max-w-prose text-dim">
        {view.week?.status === 'live'
          ? 'This week is locked and scoring. Changes here are for next week.'
          : 'Five stocks start and score their percent change. Your captain counts double. Your short scores when it falls.'}
      </p>
      <p
        role="status"
        className={`mt-3 px-3 py-2 font-medium ${note || missing.length ? 'bg-flash' : 'bg-wash'}`}
      >
        {note ??
          (missing.length
            ? `Still to choose: ${missing.join(', ')}. Anything left open is filled for you.`
            : 'Your lineup is set and saved.')}
      </p>
      <ul className="rows mt-2">
        {rows.map((symbol) => {
          const role = roleOf(lineup, symbol);
          return (
            <li
              key={symbol}
              className="grid items-center gap-x-6 gap-y-1.5 py-2.5 sm:grid-cols-[minmax(0,1fr)_auto]"
            >
              <button
                type="button"
                onClick={() => openStock(symbol)}
                className="group flex min-w-0 items-center justify-between gap-4 text-left"
              >
                <span className={`min-w-0 ${role === 'bench' ? 'opacity-70' : ''}`}>
                  <span className="font-display text-2xl leading-none font-extrabold group-hover:text-brand">
                    {symbol}
                  </span>
                  <span className="block truncate text-[0.94rem] text-dim">
                    {getStock(symbol).name}
                  </span>
                </span>
                <span className="text-right">
                  <Change value={board.quotes[symbol]?.[2]} />
                  <span className="block text-[0.88rem] text-dim">5 days</span>
                </span>
              </button>
              <fieldset disabled={busy} className="flex">
                <legend className="sr-only">Role for {symbol}</legend>
                {ROLES.map((r) => (
                  <label
                    key={r.id}
                    className={`grid min-h-10 flex-1 cursor-pointer place-items-center px-3 font-bold transition-colors has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand sm:min-w-20 ${
                      role === r.id
                        ? {
                            captain: 'bg-flash',
                            start: 'bg-brand text-white',
                            short: 'bg-ink text-white',
                            bench: 'bg-line',
                          }[r.id]
                        : 'bg-wash text-dim hover:text-ink'
                    }`}
                  >
                    <input
                      type="radio"
                      name={`role-${symbol}`}
                      className="sr-only"
                      checked={role === r.id}
                      onChange={() => choose(symbol, r.id)}
                    />
                    {r.name}
                  </label>
                ))}
              </fieldset>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Offers() {
  const { view, you, team, send, busy } = useLeagueContext();
  const open = view.trades.filter((t) => t.status === 'open');
  if (open.length === 0) return null;
  return (
    <section>
      <h2 className="text-3xl">Trade offers</h2>
      <ul className="mt-3 space-y-3">
        {open.map((t) => {
          const incoming = t.to === you;
          const [out, back] = incoming ? [t.get, t.give] : [t.give, t.get];
          return (
            <li key={t.id} className="border-2 border-line p-4">
              <p className="flex items-center gap-2.5 font-bold">
                <Crest team={team(incoming ? t.from : t.to)} size={28} />
                {incoming
                  ? `${team(t.from).name} offer you a trade`
                  : `Offered to ${team(t.to).name}`}
              </p>
              <dl className="mt-3 grid grid-cols-2 gap-4">
                <div>
                  <dt className="text-dim">You get</dt>
                  <dd className="font-display text-2xl font-extrabold">{back.join(', ')}</dd>
                </div>
                <div>
                  <dt className="text-dim">You give</dt>
                  <dd className="font-display text-2xl font-extrabold">{out.join(', ')}</dd>
                </div>
              </dl>
              {t.note && <p className="mt-2">“{t.note}”</p>}
              <div className="mt-3 flex gap-2">
                {incoming ? (
                  <>
                    <button
                      className="btn btn-primary"
                      disabled={busy}
                      onClick={() => void send({ type: 'answerTrade', id: t.id, accept: true })}
                    >
                      Accept
                    </button>
                    <button
                      className="btn"
                      disabled={busy}
                      onClick={() => void send({ type: 'answerTrade', id: t.id, accept: false })}
                    >
                      Turn down
                    </button>
                  </>
                ) : (
                  <button
                    className="btn"
                    disabled={busy}
                    onClick={() => void send({ type: 'withdrawTrade', id: t.id })}
                  >
                    Withdraw
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Claims() {
  const { view, you, send, busy } = useLeagueContext();
  if (view.claims.length === 0) return null;
  const place = view.waiverOrder.indexOf(you) + 1;
  return (
    <section>
      <h2 className="text-3xl">Waiver claims</h2>
      <p className="mt-1 text-dim">Settled when the week ends. You are number {place} in line.</p>
      <ul className="rows mt-2">
        {view.claims.map((c) => (
          <li key={c.id} className="flex items-center justify-between gap-4 py-2">
            <span>
              Add <b>{c.add}</b>, drop <b>{c.drop}</b>
            </span>
            <button
              className="btn btn-small"
              disabled={busy}
              onClick={() => void send({ type: 'cancelClaim', id: c.id })}
            >
              Cancel
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function TeamEditor({ onClose }: { onClose: () => void }) {
  const { view, you, team, send, busy, error } = useLeagueContext();
  const mine = team(you);
  const [name, setName] = useState(mine.name);
  const [kit, setKit] = useState(mine.kit);
  return (
    <Dialog title="Name and colours" onClose={onClose}>
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          void send({ type: 'editTeam', name, kit }).then((ok) => ok && onClose());
        }}
      >
        <div className="flex items-end gap-4">
          <Crest team={{ name: name || '?', kit }} size={72} />
          <div className="flex-1">
            <Field label="Team name">
              <input
                className="field"
                maxLength={24}
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </Field>
          </div>
        </div>
        <fieldset>
          <legend className="mb-1.5 font-bold">Colours</legend>
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
            {KITS.map((k, i) => {
              const taken = view.teams.some((t) => t.id !== you && t.kit === i);
              return (
                <label
                  key={k.name}
                  className={`relative block h-14 has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand ${taken ? 'opacity-25' : 'cursor-pointer'} ${kit === i ? 'ring-4 ring-ink ring-offset-2' : ''}`}
                  style={{ background: `linear-gradient(115deg, ${k.shirt} 68%, ${k.trim} 68%)` }}
                >
                  <input
                    type="radio"
                    name="kit"
                    className="sr-only"
                    disabled={taken}
                    checked={kit === i}
                    onChange={() => setKit(i)}
                  />
                  <span className="sr-only">
                    {k.name}
                    {taken && ', taken'}
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>
        <ErrorNote>{error}</ErrorNote>
        <button className="btn btn-primary" disabled={busy || !name.trim()}>
          Save
        </button>
      </form>
    </Dialog>
  );
}

export function MyTeamTab() {
  const { team, you } = useLeagueContext();
  const [editing, setEditing] = useState(false);
  return (
    <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <LineupEditor />
      <aside className="space-y-8">
        <div className="flex items-center gap-4">
          <Crest team={team(you)} size={64} />
          <div>
            <p className="font-display text-3xl leading-none font-extrabold">{team(you).name}</p>
            <button type="button" className="link mt-1" onClick={() => setEditing(true)}>
              Name and colours
            </button>
          </div>
        </div>
        <Offers />
        <Claims />
      </aside>
      {editing && <TeamEditor onClose={() => setEditing(false)} />}
    </div>
  );
}
