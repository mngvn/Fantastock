'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { getStock } from '@/game/market/universe';
import { api, messageOf } from '@/lib/api';
import { price } from '@/lib/format';
import type { Board, History } from '@/server/board';
import { Change } from './change';
import { LineChart } from './line-chart';
import { Dialog, ErrorNote } from './ui';
import { When } from './when';

const RANGES = [
  { name: '1 month', days: 21 },
  { name: '3 months', days: 63 },
  { name: '1 year', days: 260 },
];

export function StockDialog({
  symbol,
  board,
  source,
  onClose,
  children,
}: {
  symbol: string;
  board: Board;
  /** API path that serves this market's price history. */
  source: string;
  onClose: () => void;
  children?: ReactNode;
}) {
  const stock = getStock(symbol);
  const [history, setHistory] = useState<History | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [days, setDays] = useState(63);
  useEffect(() => {
    let current = true;
    api<History>(`${source}/stocks/${encodeURIComponent(symbol)}`).then(
      (h) => current && setHistory(h),
      (e: unknown) => current && setError(messageOf(e)),
    );
    return () => {
      current = false;
    };
  }, [source, symbol]);
  const quote = board.quotes[symbol];
  const part = history?.slice(-days) ?? [];
  const first = part[0]?.close;
  const news = board.news.filter((n) => n.symbol === symbol);

  return (
    <Dialog title={stock.name} onClose={onClose} wide>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div>
          <p className="text-dim">
            {symbol} · {stock.sector === 'ETF' ? 'Fund' : stock.sector}
          </p>
          {quote && (
            <p className="flex flex-wrap items-baseline gap-x-4">
              <span className="score text-5xl">{price(quote[0])}</span>
              <span>
                <Change value={quote[1]} /> <span className="text-dim">today</span>
              </span>
            </p>
          )}
          {quote && !board.open && board.news.length === 0 && (
            <p className="text-[0.94rem] text-dim">
              Market closed. Last trade <When at={quote[3]} />.
            </p>
          )}
        </div>
        <div role="group" aria-label="Chart range" className="flex">
          {RANGES.map((r) => (
            <button
              key={r.days}
              type="button"
              aria-pressed={days === r.days}
              className={`btn btn-small ${days === r.days ? 'btn-primary' : ''}`}
              onClick={() => setDays(r.days)}
            >
              {r.name}
            </button>
          ))}
        </div>
      </div>
      <div className="mt-4 min-h-60">
        {history ? (
          <>
            <LineChart
              label={`${stock.name} price`}
              dates={part.map((p) => p.date)}
              series={[
                { name: symbol, color: 'var(--color-brand)', values: part.map((p) => p.close) },
              ]}
              format={price}
              axis={(v) =>
                v >= 1000 ? `$${Math.round(v).toLocaleString('en-US')}` : `$${+v.toFixed(2)}`
              }
            />
            {first && quote && (
              <p className="mt-2">
                <Change value={(quote[0] / first - 1) * 100} /> over this chart.
              </p>
            )}
          </>
        ) : (
          !error && <p className="animate-beat pt-24 text-center text-dim">Loading prices…</p>
        )}
        <ErrorNote>{error}</ErrorNote>
      </div>
      {news.map((n) => (
        <p key={n.date} className="mt-3 border-l-4 border-flash bg-wash px-3 py-2">
          {n.headline}
        </p>
      ))}
      {children && <div className="mt-6 border-t border-line pt-5">{children}</div>}
    </Dialog>
  );
}
