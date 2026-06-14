import { useMemo, useState } from 'react';
import type { ClassicGame } from '../../types';
import { STOCKS } from '../../data/stocks';
import { useLocalStorage } from '../../services/storage';
import { useQuotes } from '../../hooks/useQuotes';
import {
  buy,
  holdingFor,
  holdingRows,
  newClassicGame,
  sell,
  summarize,
} from './classicLogic';
import { TradeDialog } from './TradeDialog';
import {
  changeClass,
  formatDate,
  formatMoney,
  formatPercent,
  formatSignedMoney,
} from '../../utils/format';

const STARTING_OPTIONS = [10_000, 25_000, 100_000];
const ALL_SYMBOLS = STOCKS.map((s) => s.symbol);

interface TradeTarget {
  symbol: string;
  side: 'buy' | 'sell';
}

export function ClassicMode() {
  const [game, setGame, clearGame] = useLocalStorage<ClassicGame | null>('fantastock.classic', null);
  const { quotes, loading, updatedAt, refresh } = useQuotes(ALL_SYMBOLS);
  const [trade, setTrade] = useState<TradeTarget | null>(null);
  const [search, setSearch] = useState('');

  const summary = useMemo(() => (game ? summarize(game, quotes) : null), [game, quotes]);
  const rows = useMemo(() => (game ? holdingRows(game, quotes) : []), [game, quotes]);

  const filteredMarket = useMemo(() => {
    const q = search.trim().toUpperCase();
    if (!q) return STOCKS;
    return STOCKS.filter(
      (s) => s.symbol.includes(q) || s.name.toUpperCase().includes(q) || s.sector.toUpperCase().includes(q),
    );
  }, [search]);

  if (!game) {
    return <ClassicSetup onStart={(cash) => setGame(newClassicGame(cash))} />;
  }

  return (
    <div>
      <div className="section-title">
        <div>
          <h1>Classic Trading</h1>
          <p className="muted" style={{ margin: 0 }}>
            Started {formatDate(game.createdAt)} with {formatMoney(game.startingCash)}
          </p>
        </div>
        <div className="row">
          <button className="btn-sm" onClick={refresh} disabled={loading}>
            {loading ? <span className="spinner" /> : '↻'} Refresh
          </button>
          <button
            className="btn-sm btn-danger"
            onClick={() => {
              if (confirm('Reset this game? Your portfolio and history will be erased.')) clearGame();
            }}
          >
            Reset
          </button>
        </div>
      </div>

      {summary && (
        <div className="panel">
          <div className="stats">
            <Stat label="Total value" value={formatMoney(summary.totalValue)} />
            <Stat
              label="Total P/L"
              value={formatSignedMoney(summary.totalPL)}
              cls={changeClass(summary.totalPL)}
              sub={formatPercent(summary.totalPLPercent)}
            />
            <Stat label="Buying power" value={formatMoney(summary.cash)} />
            <Stat label="Invested" value={formatMoney(summary.investedValue)} />
          </div>
          <p className="muted" style={{ margin: '12px 0 0', fontSize: 12 }}>
            {updatedAt ? `Prices as of ${formatDate(updatedAt)}` : 'Loading prices…'}
            {quotes[ALL_SYMBOLS[0]]?.simulated ? ' · simulated market' : ''}
          </p>
        </div>
      )}

      <div className="panel">
        <h3>Your Holdings</h3>
        {rows.length === 0 ? (
          <p className="empty">No positions yet. Buy something from the market below to get started.</p>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Symbol</th>
                <th className="num">Shares</th>
                <th className="num">Avg cost</th>
                <th className="num">Price</th>
                <th className="num">Mkt value</th>
                <th className="num">P/L</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.holding.symbol}>
                  <td>
                    <div className="sym">{r.holding.symbol}</div>
                  </td>
                  <td className="num">{r.holding.shares}</td>
                  <td className="num">{formatMoney(r.holding.avgCost)}</td>
                  <td className="num">{formatMoney(r.price)}</td>
                  <td className="num">{formatMoney(r.marketValue)}</td>
                  <td className={`num ${changeClass(r.pl)}`}>
                    {formatSignedMoney(r.pl)}
                    <div className="sub">{formatPercent(r.plPercent)}</div>
                  </td>
                  <td className="num">
                    <div className="row" style={{ justifyContent: 'flex-end' }}>
                      <button
                        className="btn-sm btn-buy"
                        onClick={() => setTrade({ symbol: r.holding.symbol, side: 'buy' })}
                      >
                        Buy
                      </button>
                      <button
                        className="btn-sm btn-sell"
                        onClick={() => setTrade({ symbol: r.holding.symbol, side: 'sell' })}
                      >
                        Sell
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="panel">
        <div className="toolbar">
          <h3 style={{ margin: 0 }}>Market</h3>
          <input
            type="search"
            placeholder="Search symbol, name, or sector…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <table className="table">
          <thead>
            <tr>
              <th>Symbol</th>
              <th>Company</th>
              <th className="num">Price</th>
              <th className="num">Day</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {filteredMarket.map((s) => {
              const q = quotes[s.symbol];
              return (
                <tr key={s.symbol}>
                  <td>
                    <div className="sym">{s.symbol}</div>
                    <div className="sub">{s.sector}</div>
                  </td>
                  <td>{s.name}</td>
                  <td className="num">{q ? formatMoney(q.price) : '—'}</td>
                  <td className={`num ${q ? changeClass(q.change) : ''}`}>
                    {q ? formatPercent(q.changePercent) : '—'}
                  </td>
                  <td className="num">
                    <button
                      className="btn-sm btn-buy"
                      disabled={!q}
                      onClick={() => setTrade({ symbol: s.symbol, side: 'buy' })}
                    >
                      Buy
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <TransactionLog game={game} />

      {trade && quotes[trade.symbol] && (
        <TradeDialog
          symbol={trade.symbol}
          side={trade.side}
          price={quotes[trade.symbol].price}
          cash={game.cash}
          ownedShares={holdingFor(game, trade.symbol)?.shares ?? 0}
          onConfirm={(shares) => {
            const price = quotes[trade.symbol].price;
            const result =
              trade.side === 'buy'
                ? buy(game, trade.symbol, shares, price)
                : sell(game, trade.symbol, shares, price);
            if (!result.ok) return result.error ?? 'Trade failed.';
            setGame(result.game!);
            return null;
          }}
          onClose={() => setTrade(null)}
        />
      )}
    </div>
  );
}

function Stat({ label, value, sub, cls }: { label: string; value: string; sub?: string; cls?: string }) {
  return (
    <div className="stat">
      <div className="label">{label}</div>
      <div className={`value ${cls ?? ''}`}>{value}</div>
      {sub && <div className={`sub ${cls ?? ''}`}>{sub}</div>}
    </div>
  );
}

function ClassicSetup({ onStart }: { onStart: (cash: number) => void }) {
  const [custom, setCustom] = useState('');
  return (
    <div className="panel" style={{ maxWidth: 560, margin: '20px auto' }}>
      <h1>New Classic Game</h1>
      <p className="muted">Pick your starting balance. You can reset and start over anytime.</p>
      <div className="row" style={{ flexWrap: 'wrap', marginTop: 8 }}>
        {STARTING_OPTIONS.map((amt) => (
          <button key={amt} className="btn-accent" onClick={() => onStart(amt)}>
            {formatMoney(amt)}
          </button>
        ))}
      </div>
      <div className="divider" />
      <div className="inline-form">
        <div className="field">
          <label htmlFor="custom-cash">Custom amount</label>
          <input
            id="custom-cash"
            type="number"
            min={100}
            step={100}
            placeholder="50000"
            value={custom}
            onChange={(e) => setCustom(e.target.value)}
          />
        </div>
        <button
          className="btn-primary"
          disabled={!(Number(custom) >= 100)}
          onClick={() => onStart(Number(custom))}
        >
          Start
        </button>
      </div>
    </div>
  );
}

function TransactionLog({ game }: { game: ClassicGame }) {
  if (game.transactions.length === 0) return null;
  return (
    <div className="panel">
      <h3>Trade History</h3>
      <table className="table">
        <thead>
          <tr>
            <th>When</th>
            <th>Action</th>
            <th>Symbol</th>
            <th className="num">Shares</th>
            <th className="num">Price</th>
            <th className="num">Total</th>
          </tr>
        </thead>
        <tbody>
          {game.transactions.slice(0, 30).map((t) => (
            <tr key={t.id}>
              <td className="sub">{formatDate(t.timestamp)}</td>
              <td className={t.type === 'buy' ? 'pos' : 'neg'} style={{ fontWeight: 700 }}>
                {t.type.toUpperCase()}
              </td>
              <td className="sym">{t.symbol}</td>
              <td className="num">{t.shares}</td>
              <td className="num">{formatMoney(t.price)}</td>
              <td className="num">{formatMoney(t.shares * t.price)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
