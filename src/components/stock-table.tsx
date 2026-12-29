'use client';

import { useDeferredValue, useMemo, useState, type ReactNode } from 'react';
import { SECTORS, STOCKS, type Stock } from '@/game/market/universe';
import { price } from '@/lib/format';
import type { Board } from '@/server/board';
import { Change } from './change';

const SORTS = {
  rank: 'Best known',
  up: 'Rising this week',
  down: 'Falling this week',
  name: 'Name',
} as const;
type Sort = keyof typeof SORTS;
const PAGE = 40;

/** Every stock, searchable. Used to draft, sign, trade and browse. */
export function StockTable({
  board,
  order = STOCKS,
  include,
  onOpen,
  detail,
  action,
}: {
  board: Board;
  /** The order for "Best known". */
  order?: Stock[];
  include?: (symbol: string) => boolean;
  onOpen: (symbol: string) => void;
  detail?: (symbol: string) => ReactNode;
  action?: (symbol: string) => ReactNode;
}) {
  const [query, setQuery] = useState('');
  const [sector, setSector] = useState('');
  const [sort, setSort] = useState<Sort>('rank');
  const [shown, setShown] = useState(PAGE);
  const words = useDeferredValue(query.trim().toLowerCase());

  const found = useMemo(() => {
    const week = (s: Stock) => board.quotes[s.symbol]?.[2] ?? 0;
    const list = order.filter(
      (s) =>
        board.quotes[s.symbol] &&
        (!include || include(s.symbol)) &&
        (!sector || s.sector === sector) &&
        (!words ||
          s.symbol.toLowerCase().startsWith(words) ||
          s.name.toLowerCase().includes(words)),
    );
    if (sort === 'name') return list.sort((a, b) => a.name.localeCompare(b.name));
    if (sort === 'up') return list.sort((a, b) => week(b) - week(a));
    if (sort === 'down') return list.sort((a, b) => week(a) - week(b));
    return words
      ? list.sort(
          (a, b) =>
            Number(b.symbol.toLowerCase() === words) - Number(a.symbol.toLowerCase() === words),
        )
      : list;
  }, [board.quotes, order, include, sector, words, sort]);

  return (
    <div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-[1fr_auto_auto]">
        <input
          className="field col-span-2 sm:col-span-1"
          type="search"
          aria-label="Search stocks"
          placeholder="Search by name or ticker"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setShown(PAGE);
          }}
        />
        <select
          className="field"
          aria-label="Sector"
          value={sector}
          onChange={(e) => setSector(e.target.value)}
        >
          <option value="">All sectors</option>
          {SECTORS.map((s) => (
            <option key={s} value={s}>
              {s === 'ETF' ? 'Funds' : s}
            </option>
          ))}
        </select>
        <select
          className="field"
          aria-label="Sort by"
          value={sort}
          onChange={(e) => setSort(e.target.value as Sort)}
        >
          {Object.entries(SORTS).map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </div>
      <ul className="rows mt-3" aria-label="Stocks">
        {found.slice(0, shown).map((s) => {
          const [now, day, week] = board.quotes[s.symbol]!;
          return (
            <li key={s.symbol} className="flex items-center gap-3 py-2">
              <button
                type="button"
                className="group grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 text-left sm:grid-cols-[minmax(0,1fr)_6rem_6rem_6rem]"
                onClick={() => onOpen(s.symbol)}
              >
                <span className="min-w-0">
                  <span className="flex items-baseline gap-2">
                    <span className="font-display text-2xl leading-none font-extrabold group-hover:text-brand">
                      {s.symbol}
                    </span>
                    {detail?.(s.symbol)}
                  </span>
                  <span className="block truncate text-[0.94rem] text-dim">{s.name}</span>
                </span>
                <span className="num text-right">
                  <span className="block">{price(now)}</span>
                  <span className="text-[0.94rem] sm:hidden">
                    <Change value={week} />
                  </span>
                </span>
                <span className="hidden text-right sm:block">
                  <Change value={day} />
                  <span className="block text-[0.88rem] text-dim">today</span>
                </span>
                <span className="hidden text-right sm:block">
                  <Change value={week} />
                  <span className="block text-[0.88rem] text-dim">5 days</span>
                </span>
              </button>
              {action?.(s.symbol)}
            </li>
          );
        })}
      </ul>
      {found.length === 0 && <p className="py-6 text-dim">No stocks match that.</p>}
      {found.length > shown && (
        <button type="button" className="btn mt-3 w-full" onClick={() => setShown(shown + PAGE)}>
          Show more ({found.length - shown} left)
        </button>
      )}
    </div>
  );
}
