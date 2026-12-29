'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { getStock, STOCKS } from '@/game/market/universe';
import {
  amountCents,
  portfolioValue,
  sectorShares,
  START_CENTS,
  type Order,
} from '@/game/practice/portfolio';
import { api, messageOf } from '@/lib/api';
import { marketDate, money, percent, roundMoney, shares } from '@/lib/format';
import type { Kind, PracticeCommand, PracticeView } from '@/server/practice';
import { Change } from '../change';
import { LineChart } from '../line-chart';
import { StockDialog } from '../stock-dialog';
import { StockTable } from '../stock-table';
import { Dialog, ErrorNote } from '../ui';
import { When } from '../when';
import { currentSession } from '@/game/market/calendar';
import { Ticket } from './ticket';

const LIVE_REFRESH_MS = 60_000;
const orderName = (o: Order): string =>
  o.type === 'market'
    ? `${o.side === 'buy' ? 'Buy' : 'Sell'} at the next price`
    : `${o.side === 'buy' ? 'Buy' : 'Sell'} at ${money(o.priceCents!)} (${o.type})`;

export function Practice({
  initial,
  kind,
  liveAvailable,
}: {
  initial: PracticeView;
  kind: Kind;
  liveAvailable: boolean;
}) {
  const [view, setView] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stock, setStock] = useState<string | null>(null);
  const [resetting, setResetting] = useState(false);
  const { portfolio: p, board } = view;

  useEffect(() => {
    if (kind !== 'live') return;
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible')
        void api<PracticeView>(`practice/${kind}`).then(setView, () => undefined);
    }, LIVE_REFRESH_MS);
    return () => clearInterval(timer);
  }, [kind]);

  const send = async (command: PracticeCommand): Promise<boolean> => {
    setBusy(true);
    setError(null);
    try {
      setView(await api<PracticeView>(`practice/${kind}`, 'POST', command));
      return true;
    } catch (e) {
      setError(messageOf(e));
      return false;
    } finally {
      setBusy(false);
    }
  };
  const open = (symbol: string) => {
    setError(null);
    setStock(symbol);
  };

  const price = (symbol: string) => board.quotes[symbol]?.[0] ?? null;
  const value = portfolioValue({ ...p, sandbox: null }, price);
  const gain = (value / START_CENTS - 1) * 100;
  const spy = price('SPY');
  const index = p.indexStart && spy ? Math.round((START_CENTS * spy) / p.indexStart) : START_CENTS;
  const today = currentSession(board.now);
  // The last point is the value now, unless that day has already been recorded.
  const past = p.history.filter((h) => h.date < today);
  const dates = [...past.map((h) => h.date), today];
  const holdings = Object.entries(p.positions).sort(
    (a, b) => amountCents(b[1].units, price(b[0]) ?? 0) - amountCents(a[1].units, price(a[0]) ?? 0),
  );
  const sectors = sectorShares({ ...p, sandbox: null }, price);
  const invested = sectors.reduce((n, s) => n + s.cents, 0);
  const tab = (id: Kind, name: string) => (
    <Link
      href={id === 'live' ? '/practice?market=live' : '/practice'}
      aria-current={kind === id ? 'page' : undefined}
      className={`grid min-h-12 place-items-center px-5 font-display text-2xl font-extrabold whitespace-nowrap ${kind === id ? 'bg-paper text-ink' : 'hover:bg-white/15'}`}
    >
      {name}
    </Link>
  );

  return (
    <>
      <div className="on-colour bg-brand text-white">
        <div className="page pt-6">
          <h1 className="text-3xl">Practice portfolio</h1>
          <div className="mt-2 flex flex-wrap items-end gap-x-10 gap-y-3">
            <p className="score text-7xl sm:text-8xl">{roundMoney(value)}</p>
            <p className="pb-1 text-lg">
              {percent(gain)} since you started with {roundMoney(START_CENTS)}.
              <br />
              The S&P 500: {percent((index / START_CENTS - 1) * 100)}.
            </p>
          </div>
          <nav aria-label="Market" className="mt-5 flex">
            {tab('sandbox', 'Sandbox market')}
            {liveAvailable ? (
              tab('live', 'Live market')
            ) : (
              <span className="grid min-h-12 place-items-center px-4 text-white/85">
                Live prices are not set up yet
              </span>
            )}
          </nav>
        </div>
      </div>
      <main className="page space-y-10 pt-6">
        {!stock && !resetting && <ErrorNote>{error}</ErrorNote>}
        {kind === 'sandbox' ? (
          <div className="flex flex-wrap items-center justify-between gap-3 bg-wash px-4 py-3">
            <p>
              Sandbox date: <b>{marketDate(today, true)}</b>. Prices here are made up.
            </p>
            <div className="flex flex-wrap gap-2">
              {([1, 5, 21] as const).map((days) => (
                <button
                  key={days}
                  className={`btn ${days === 1 ? 'btn-primary' : 'bg-paper'}`}
                  disabled={busy}
                  onClick={() => void send({ type: 'forward', days })}
                >
                  {{ 1: 'Next day', 5: 'Next week', 21: 'Next month' }[days]}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <p className="bg-wash px-4 py-3">
            {board.open
              ? 'The market is open. Prices refresh every minute.'
              : 'The market is closed. Orders you place now wait for the opening bell.'}{' '}
            <span className="text-dim">
              Updated <When at={board.now} />.
            </span>
          </p>
        )}

        <section>
          <h2 className="mb-3 text-3xl">You against the market</h2>
          <LineChart
            label="Portfolio value compared with the S&P 500"
            dates={dates}
            series={[
              {
                name: 'You',
                color: 'var(--color-brand)',
                values: [...past.map((h) => h.value / 100), value / 100],
              },
              {
                name: 'Same money in the S&P 500',
                color: '#7d8494',
                values: [...past.map((h) => h.index / 100), index / 100],
              },
            ]}
            format={(v) => roundMoney(v * 100)}
            axis={(v) => `$${(v / 1000).toLocaleString('en-US', { maximumFractionDigits: 1 })}K`}
          />
        </section>

        <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <section>
            <h2 className="text-3xl">What you own</h2>
            <ul className="rows mt-2">
              {holdings.map(([symbol, h]) => {
                const now = amountCents(h.units, Math.round((price(symbol) ?? 0) * 100));
                return (
                  <li key={symbol}>
                    <button
                      type="button"
                      className="group flex w-full items-center justify-between gap-4 py-2.5 text-left"
                      onClick={() => open(symbol)}
                    >
                      <span className="min-w-0">
                        <span className="font-display text-2xl leading-none font-extrabold group-hover:text-brand">
                          {symbol}
                        </span>
                        <span className="block truncate text-[0.94rem] text-dim">
                          {shares(h.units)} {h.units === 1000 ? 'share' : 'shares'} of{' '}
                          {getStock(symbol).name}
                        </span>
                      </span>
                      <span className="text-right">
                        <span className="num block font-bold">{money(now)}</span>
                        <Change value={(now / h.costCents - 1) * 100} />
                      </span>
                    </button>
                  </li>
                );
              })}
              <li className="flex justify-between py-2.5">
                <span>Cash</span>
                <span className="num font-bold">{money(p.cash)}</span>
              </li>
            </ul>
            {holdings.length === 0 && (
              <p className="text-dim">Choose a stock below to make your first trade.</p>
            )}
          </section>
          <aside className="space-y-8">
            {p.orders.length > 0 && (
              <section>
                <h2 className="text-3xl">Waiting orders</h2>
                <ul className="rows mt-1">
                  {p.orders.map((o) => (
                    <li key={o.id} className="flex items-center justify-between gap-3 py-2">
                      <span>
                        <b>
                          {shares(o.units)} {o.symbol}
                        </b>
                        <span className="block text-[0.94rem] text-dim">{orderName(o)}</span>
                      </span>
                      <button
                        className="btn btn-small"
                        disabled={busy}
                        onClick={() => void send({ type: 'cancel', id: o.id })}
                      >
                        Cancel
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {sectors.length > 0 && (
              <section>
                <h2 className="text-3xl">By sector</h2>
                <ul className="mt-2 space-y-2.5">
                  {sectors.map((s) => (
                    <li key={s.sector}>
                      <span className="flex justify-between">
                        <span>{s.sector === 'ETF' ? 'Funds' : s.sector}</span>
                        <span className="num">{Math.round((s.cents / invested) * 100)}%</span>
                      </span>
                      <span
                        aria-hidden
                        className="mt-1 block h-2.5 rounded-r bg-brand"
                        style={{ width: `${(s.cents / invested) * 100}%` }}
                      />
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </aside>
        </div>

        <section>
          <h2 className="mb-3 text-3xl">Trade</h2>
          <StockTable board={board} onOpen={open} />
        </section>

        {p.trades.length > 0 && (
          <section>
            <h2 className="text-3xl">Recent trades</h2>
            <ul className="rows mt-2">
              {[...p.trades]
                .reverse()
                .slice(0, 20)
                .map((t) => (
                  <li key={t.id} className="flex items-center justify-between gap-4 py-2">
                    <span>
                      {t.note ? (
                        <>
                          <b>{t.symbol}</b> <span className="text-dim">{t.note}</span>
                        </>
                      ) : (
                        <>
                          {t.side === 'buy' ? 'Bought' : 'Sold'}{' '}
                          <b>
                            {shares(t.units)} {t.symbol}
                          </b>{' '}
                          at {money(t.priceCents)}
                        </>
                      )}
                    </span>
                    {t.gainCents !== null && (
                      <span
                        className={`num font-bold ${t.gainCents < 0 ? 'text-down' : 'text-up'}`}
                      >
                        {t.gainCents > 0 && '+'}
                        {money(t.gainCents)}
                      </span>
                    )}
                  </li>
                ))}
            </ul>
          </section>
        )}
        <button type="button" className="btn btn-danger" onClick={() => setResetting(true)}>
          Start this portfolio again
        </button>
      </main>

      {resetting && (
        <Dialog title="Start again?" onClose={() => setResetting(false)}>
          <p>
            Your holdings, orders and history in this market are cleared, and you get{' '}
            {roundMoney(START_CENTS)} of pretend cash. Badges stay.
          </p>
          <button
            className="btn btn-danger mt-4"
            disabled={busy}
            onClick={() => void send({ type: 'reset' }).then((ok) => ok && setResetting(false))}
          >
            Clear and start again
          </button>
          <ErrorNote>{error}</ErrorNote>
        </Dialog>
      )}
      {stock && STOCKS.some((s) => s.symbol === stock) && (
        <StockDialog
          key={stock}
          symbol={stock}
          board={board}
          source={`practice/${kind}`}
          onClose={() => setStock(null)}
        >
          <Ticket
            symbol={stock}
            price={price(stock)}
            cash={p.cash}
            owned={p.positions[stock]?.units ?? 0}
            open={board.open}
            busy={busy}
            error={error}
            onOrder={(order) =>
              void send({ type: 'order', order }).then((ok) => ok && setStock(null))
            }
          />
        </StockDialog>
      )}
    </>
  );
}
