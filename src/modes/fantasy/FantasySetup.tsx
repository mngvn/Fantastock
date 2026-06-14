import { useState } from 'react';

interface FantasySetupProps {
  onStart: (names: string[], rosterSize: number) => void;
}

const MIN_PLAYERS = 2;
const MAX_PLAYERS = 8;
const ROSTER_OPTIONS = [3, 4, 5, 6, 8];

export function FantasySetup({ onStart }: FantasySetupProps) {
  const [names, setNames] = useState<string[]>(['Player 1', 'Player 2']);
  const [rosterSize, setRosterSize] = useState(5);

  const setName = (i: number, value: string) =>
    setNames((prev) => prev.map((n, idx) => (idx === i ? value : n)));

  const addPlayer = () =>
    setNames((prev) => (prev.length < MAX_PLAYERS ? [...prev, `Player ${prev.length + 1}`] : prev));

  const removePlayer = (i: number) =>
    setNames((prev) => (prev.length > MIN_PLAYERS ? prev.filter((_, idx) => idx !== i) : prev));

  const valid = names.every((n) => n.trim().length > 0) && names.length >= MIN_PLAYERS;

  return (
    <div className="panel" style={{ maxWidth: 640, margin: '20px auto' }}>
      <h1>New Fantasy League 🏈</h1>
      <p className="muted">
        Add 2–8 players sharing this device. You’ll snake-draft stocks in turns, then standings
        update live as the market moves.
      </p>

      <h3 style={{ marginTop: 20 }}>Players</h3>
      <div className="grid">
        {names.map((name, i) => (
          <div className="row" key={i}>
            <span className="player-chip">{i + 1}</span>
            <input
              style={{ flex: 1 }}
              value={name}
              maxLength={24}
              onChange={(e) => setName(i, e.target.value)}
              placeholder={`Player ${i + 1}`}
            />
            <button
              className="btn-sm btn-danger"
              onClick={() => removePlayer(i)}
              disabled={names.length <= MIN_PLAYERS}
              aria-label="Remove player"
            >
              ✕
            </button>
          </div>
        ))}
      </div>
      <button
        className="btn-sm btn-ghost"
        style={{ marginTop: 12 }}
        onClick={addPlayer}
        disabled={names.length >= MAX_PLAYERS}
      >
        + Add player
      </button>

      <div className="divider" />

      <div className="field">
        <label>Stocks per roster</label>
        <div className="row" style={{ flexWrap: 'wrap' }}>
          {ROSTER_OPTIONS.map((size) => (
            <button
              key={size}
              className={size === rosterSize ? 'btn-accent' : ''}
              onClick={() => setRosterSize(size)}
            >
              {size}
            </button>
          ))}
        </div>
        <p className="sub" style={{ margin: '6px 0 0' }}>
          {names.length} players × {rosterSize} picks = {names.length * rosterSize} total selections
        </p>
      </div>

      <div className="divider" />

      <button
        className="btn-primary"
        disabled={!valid}
        onClick={() => onStart(names, rosterSize)}
        style={{ width: '100%' }}
      >
        Start draft
      </button>
    </div>
  );
}
