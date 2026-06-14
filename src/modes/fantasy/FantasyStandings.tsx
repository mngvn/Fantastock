import { useMemo } from 'react';
import type { FantasyGame } from '../../types';
import { useQuotes } from '../../hooks/useQuotes';
import { standings } from './fantasyLogic';
import {
  changeClass,
  formatDate,
  formatMoney,
  formatPercent,
  formatSignedMoney,
} from '../../utils/format';

interface FantasyStandingsProps {
  game: FantasyGame;
  onReset: () => void;
}

const MEDALS = ['🥇', '🥈', '🥉'];

export function FantasyStandings({ game, onReset }: FantasyStandingsProps) {
  const symbols = useMemo(
    () => Array.from(new Set(game.players.flatMap((p) => p.picks.map((pk) => pk.symbol)))),
    [game],
  );
  const { quotes, loading, updatedAt, refresh } = useQuotes(symbols, 60_000);
  const table = useMemo(() => standings(game, quotes), [game, quotes]);
  const leader = table[0];

  return (
    <div>
      <div className="section-title">
        <div>
          <h1>League Standings</h1>
          <p className="muted" style={{ margin: 0 }}>
            Drafted {formatDate(game.createdAt)} · {game.players.length} players
          </p>
        </div>
        <div className="row">
          <button className="btn-sm" onClick={refresh} disabled={loading}>
            {loading ? <span className="spinner" /> : '↻'} Refresh
          </button>
          <button
            className="btn-sm btn-danger"
            onClick={() => {
              if (confirm('Start a brand new league? This draft will be erased.')) onReset();
            }}
          >
            New league
          </button>
        </div>
      </div>

      {leader && (
        <div className="turn-banner">
          <span className="badge">Current leader</span>
          <span className="who pos">{leader.player.name}</span>
          <span className={changeClass(leader.gainPercent)}>{formatPercent(leader.gainPercent)}</span>
        </div>
      )}

      <div className="panel" style={{ marginTop: 18 }}>
        <table className="table">
          <thead>
            <tr>
              <th>#</th>
              <th>Player</th>
              <th className="num">Draft value</th>
              <th className="num">Current</th>
              <th className="num">Gain</th>
              <th className="num">Return</th>
            </tr>
          </thead>
          <tbody>
            {table.map((row) => (
              <tr key={row.player.id}>
                <td>
                  <span className="medal">{MEDALS[row.rank - 1] ?? row.rank}</span>
                </td>
                <td className="sym">{row.player.name}</td>
                <td className="num">{formatMoney(row.draftValue)}</td>
                <td className="num">{formatMoney(row.currentValue)}</td>
                <td className={`num ${changeClass(row.gain)}`}>{formatSignedMoney(row.gain)}</td>
                <td className={`num ${changeClass(row.gainPercent)}`} style={{ fontWeight: 800 }}>
                  {formatPercent(row.gainPercent)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="muted" style={{ margin: '12px 0 0', fontSize: 12 }}>
          {updatedAt ? `Prices as of ${formatDate(updatedAt)}` : 'Loading prices…'}
          {symbols[0] && quotes[symbols[0]]?.simulated ? ' · simulated market' : ''} · auto-refreshes
          every 60s
        </p>
      </div>

      <div className="panel">
        <h3>Roster Detail</h3>
        <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))' }}>
          {table.map((row) => (
            <div key={row.player.id} className="stat">
              <div className="spread">
                <strong>
                  {MEDALS[row.rank - 1] ?? `#${row.rank}`} {row.player.name}
                </strong>
                <span className={changeClass(row.gainPercent)} style={{ fontWeight: 700 }}>
                  {formatPercent(row.gainPercent)}
                </span>
              </div>
              <table className="table" style={{ marginTop: 8 }}>
                <tbody>
                  {row.player.picks.map((pick) => {
                    const q = quotes[pick.symbol];
                    const price = q?.price ?? pick.draftPrice;
                    const pct =
                      pick.draftPrice === 0
                        ? 0
                        : ((price - pick.draftPrice) / pick.draftPrice) * 100;
                    return (
                      <tr key={pick.symbol}>
                        <td className="sym">{pick.symbol}</td>
                        <td className="num sub">{formatMoney(pick.draftPrice)}</td>
                        <td className="num">{formatMoney(price)}</td>
                        <td className={`num ${changeClass(pct)}`}>{formatPercent(pct)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
