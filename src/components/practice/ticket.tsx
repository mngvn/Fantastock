'use client';

import { useState } from 'react';
import { amountCents, type OrderInput } from '@/game/practice/portfolio';
import { money, shares } from '@/lib/format';
import { Choices, ErrorNote, Field } from '../ui';

const TYPES = [
  { id: 'market', name: 'Market', blurb: 'Trade now, at the current price.' },
  { id: 'limit', name: 'Limit', blurb: 'Only at your price or better.' },
  { id: 'stop', name: 'Stop', blurb: 'Once the price crosses your line.' },
] as const;

/** Reads a typed number, or null when it is not one. */
const parse = (text: string): number | null => {
  const n = Number(text.replace(/[$,\s]/g, ''));
  return text.trim() && Number.isFinite(n) && n > 0 ? n : null;
};

export function Ticket({
  symbol,
  price,
  cash,
  owned,
  open,
  busy,
  error,
  onOrder,
}: {
  symbol: string;
  price: number | null;
  cash: number;
  /** Thousandths of a share. */
  owned: number;
  open: boolean;
  busy: boolean;
  error: string | null;
  onOrder: (order: OrderInput) => void;
}) {
  const [side, setSide] = useState<'buy' | 'sell'>('buy');
  const [type, setType] = useState<OrderInput['type']>('market');
  const [count, setCount] = useState('');
  const [limit, setLimit] = useState('');
  const units = Math.round((parse(count) ?? 0) * 1000);
  const wanted = parse(limit);
  const each = type === 'market' ? price : wanted;
  const total = each ? amountCents(units, Math.round(each * 100)) : 0;
  const ready = units > 0 && each !== null;
  const most = each ? Math.floor((cash / (each * 100)) * 100) / 100 : 0;

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        onOrder({
          symbol,
          side,
          type,
          units,
          priceCents: type === 'market' ? null : Math.round(wanted! * 100),
        });
      }}
    >
      {owned > 0 && (
        <Choices
          legend={`You own ${shares(owned)}`}
          name="side"
          columns="grid-cols-2"
          value={side}
          onChange={setSide}
          options={[
            { id: 'buy', name: 'Buy' },
            { id: 'sell', name: 'Sell' },
          ]}
        />
      )}
      <Choices
        legend="Order type"
        name="type"
        columns="sm:grid-cols-3"
        value={type}
        onChange={setType}
        options={TYPES}
      />
      <div className="grid grid-cols-2 gap-3">
        <Field
          label="Shares"
          hint={
            side === 'sell' ? (
              <button type="button" className="link" onClick={() => setCount(String(owned / 1000))}>
                Sell all
              </button>
            ) : (
              most > 0 && `Up to ${most.toLocaleString('en-US')}`
            )
          }
        >
          <input
            className="field"
            inputMode="decimal"
            autoComplete="off"
            required
            value={count}
            onChange={(e) => setCount(e.target.value)}
          />
        </Field>
        {type !== 'market' && (
          <Field label={type === 'limit' ? 'Limit price' : 'Stop price'}>
            <input
              className="field"
              inputMode="decimal"
              autoComplete="off"
              required
              placeholder={price?.toFixed(2)}
              value={limit}
              onChange={(e) => setLimit(e.target.value)}
            />
          </Field>
        )}
      </div>
      <ErrorNote>{error}</ErrorNote>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <button className="btn btn-primary px-6" disabled={busy || !ready}>
          {side === 'buy' ? 'Buy' : 'Sell'} {symbol}
        </button>
        <p>
          {ready ? (
            <>
              About <b className="num">{money(total)}</b>
              {side === 'buy' ? ` of your ${money(cash)} cash.` : ' added to your cash.'}
            </>
          ) : (
            `You have ${money(cash)} in cash.`
          )}{' '}
          {!open && type === 'market' && 'It will wait for the opening bell.'}
        </p>
      </div>
    </form>
  );
}
