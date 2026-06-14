import { useMemo, useState } from 'react';
import type { FantasyGame } from '../../types';
import { STOCKS } from '../../data/stocks';
import { useQuotes } from '../../hooks/useQuotes';
import { currentPlayer, isDrafted, pickInfo } from './fantasyLogic';
import { changeClass, formatMoney, formatPercent } from '../../utils/format';

interface FantasyDraftProps {
  game: FantasyGame;
  onDraft: (symbol: string, price: number) => void;
  onUndo: () => void;
  onReset: () => void;
}

const ALL_SYMBOLS = STOCKS.map((s) => s.symbol);

export function FantasyDraft({ game, onDraft, onUndo, onReset }: FantasyDraftProps) {
  const { quotes, loading } = useQuotes(ALL_SYMBOLS);
  const [search, setSearch] = useState('');

  const player = currentPlayer(game);
  const info = pickInfo(game);

  const available = useMemo(() => {
    const q = search.trim().toUpperCase();
    return STOCKS.filter((s) => {
      if (isDrafted(game, s.symbol)) return false;
      if (!q) return true;
      return (
        s.symbol.includes(q) || s.name.toUpperCase().includes(q) || s.sector.toUpperCase().includes(q)
      );
    });
  }, [search, game]);

  return (
    <div>
      <div className="section-title">
        <h1>Draft Room</h1>
        <div className="row">
          <button className="btn-sm" onClick={onUndo} disabled={game.currentPick === 0}>
            ↶ Undo pick
          </button>
          <button
            className="btn-sm btn-danger"
            onClick={() => {
              if (confirm('Abandon this draft and start over?')) onReset();
            }}
          >
            Reset
          </button>
        </div>
      </div>

      <div className="turn-banner">
        <span className="badge">
          Round {info.round} · Pick {info.overall} of {game.pickOrder.length}
        </span>
        <span>On the clock:</span>
        <span className="who pos">{player?.name}</span>
        {loading && <span className="spinner" />}
      </div>

      <div className="grid" style={{ gridTemplateColumns: '1fr', marginTop: 18 }}>
        <div className="panel">
          <div className="toolbar">
            <h3 style={{ margin: 0 }}>Available Stocks</h3>
            <input
              type="search"
              placeholder="Search symbol, name, or sector…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          {available.length === 0 ? (
            <p className="empty">No matching stocks available.</p>
          ) : (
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
                {available.map((s) => {
                  const quote = quotes[s.symbol];
                  return (
                    <tr key={s.symbol}>
                      <td>
                        <div className="sym">{s.symbol}</div>
                        <div className="sub">{s.sector}</div>
                      </td>
                      <td>{s.name}</td>
                      <td className="num">{quote ? formatMoney(quote.price) : '—'}</td>
                      <td className={`num ${quote ? changeClass(quote.change) : ''}`}>
                        {quote ? formatPercent(quote.changePercent) : '—'}
                      </td>
                      <td className="num">
                        <button
                          className="btn-sm btn-accent"
                          disabled={!quote}
                          onClick={() => quote && onDraft(s.symbol, quote.price)}
                        >
                          Draft
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        <RosterBoard game={game} />
      </div>
    </div>
  );
}

function RosterBoard({ game }: { game: FantasyGame }) {
  const activeId = game.pickOrder[game.currentPick];
  return (
    <div className="panel">
      <h3>Rosters</h3>
      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' }}>
        {game.players.map((p) => (
          <div
            key={p.id}
            className="stat"
            style={p.id === activeId ? { borderColor: 'var(--accent)' } : undefined}
          >
            <div className="spread">
              <strong>{p.name}</strong>
              <span className="sub">
                {p.picks.length}/{game.rosterSize}
              </span>
            </div>
            <div style={{ marginTop: 8 }}>
              {p.picks.length === 0 ? (
                <span className="sub">No picks yet</span>
              ) : (
                p.picks.map((pick) => (
                  <div key={pick.symbol} className="spread" style={{ padding: '3px 0' }}>
                    <span className="sym">{pick.symbol}</span>
                    <span className="sub">{formatMoney(pick.draftPrice)}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
