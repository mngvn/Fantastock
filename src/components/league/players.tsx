'use client';

import { useState } from 'react';
import { RANKED } from '@/game/league/bots';
import { getStock } from '@/game/market/universe';
import { StockTable } from '../stock-table';
import { Dialog, ErrorNote, Field } from '../ui';
import { useLeagueContext } from './context';

/** Pick up a stock nobody has, in exchange for one of yours. */
export function ClaimForm({ symbol, onDone }: { symbol: string; onDone: () => void }) {
  const { view, you, send, busy } = useLeagueContext();
  const [drop, setDrop] = useState('');
  const live = view.week?.status === 'live';
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        void send({ type: 'claim', add: symbol, drop }).then((ok) => ok && onDone());
      }}
    >
      <p>
        {live
          ? `Nobody has ${symbol}. Claims are settled when the week ends, in waiver order. You are number ${view.waiverOrder.indexOf(you) + 1}.`
          : `Nobody has ${symbol}. Between weeks it is first come, first served.`}
      </p>
      <Field label="Drop from your team">
        <select className="field" required value={drop} onChange={(e) => setDrop(e.target.value)}>
          <option value="" disabled>
            Choose one
          </option>
          {view.rosters[you]?.map((s) => (
            <option key={s} value={s}>
              {s} · {getStock(s).name}
            </option>
          ))}
        </select>
      </Field>
      <button className="btn btn-primary" disabled={busy || !drop}>
        {live ? 'Put in a claim' : `Sign ${symbol}`}
      </button>
    </form>
  );
}

export function TradeDialog({
  to,
  symbol,
  onClose,
}: {
  to: string;
  symbol?: string;
  onClose: () => void;
}) {
  const { view, you, team, send, busy, error } = useLeagueContext();
  const [give, setGive] = useState<string[]>([]);
  const [get, setGet] = useState<string[]>(symbol ? [symbol] : []);
  const [note, setNote] = useState('');
  const ready = give.length > 0 && give.length === get.length;
  const pick = (
    legend: string,
    roster: string[],
    chosen: string[],
    set: (next: string[]) => void,
  ) => (
    <fieldset className="min-w-0">
      <legend className="mb-1.5 font-bold">{legend}</legend>
      <div className="space-y-1">
        {roster.map((s) => (
          <label
            key={s}
            className="choice flex cursor-pointer items-center gap-2.5 px-3 py-1.5 has-focus-visible:outline-3 has-focus-visible:outline-brand"
          >
            <input
              type="checkbox"
              className="size-4 accent-brand"
              checked={chosen.includes(s)}
              disabled={!chosen.includes(s) && chosen.length >= 3}
              onChange={(e) =>
                set(e.target.checked ? [...chosen, s] : chosen.filter((x) => x !== s))
              }
            />
            <span className="min-w-0">
              <span className="font-display text-xl font-extrabold">{s}</span>
              <span className="block truncate text-[0.88rem] leading-tight text-dim">
                {getStock(s).name}
              </span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
  return (
    <Dialog title={`Trade with ${team(to).name}`} onClose={onClose} wide>
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          void send({ type: 'proposeTrade', to, give, get, note }).then((ok) => ok && onClose());
        }}
      >
        <div className="grid grid-cols-2 gap-3 sm:gap-6">
          {pick('You give', view.rosters[you] ?? [], give, setGive)}
          {pick('You get', view.rosters[to] ?? [], get, setGet)}
        </div>
        <ErrorNote>{error}</ErrorNote>
        <Field label="Message (optional)">
          <input
            className="field"
            maxLength={200}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </Field>
        <div className="flex flex-wrap items-center gap-4">
          <button className="btn btn-primary" disabled={busy || !ready}>
            Send offer
          </button>
          {!ready && <p className="text-dim">Choose up to three, the same number on each side.</p>}
        </div>
      </form>
    </Dialog>
  );
}

export function PlayersTab() {
  const { board, owner, team, openStock, you } = useLeagueContext();
  const [free, setFree] = useState(true);
  return (
    <section>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <h2 className="text-4xl">Players</h2>
        <label className="flex min-h-11 cursor-pointer items-center gap-2.5 font-bold">
          <input
            type="checkbox"
            className="size-5 accent-brand"
            checked={free}
            onChange={(e) => setFree(e.target.checked)}
          />
          Free agents only
        </label>
      </div>
      <StockTable
        board={board}
        order={RANKED}
        include={free ? (s) => !owner.has(s) : undefined}
        onOpen={openStock}
        detail={(s) => {
          const id = owner.get(s);
          return (
            id && (
              <span className="truncate text-[0.94rem] font-medium text-dim">
                {id === you ? 'Your team' : team(id).name}
              </span>
            )
          );
        }}
      />
    </section>
  );
}
