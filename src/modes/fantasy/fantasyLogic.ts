import type { FantasyGame, FantasyPlayer, QuoteMap } from '../../types';
import { uid } from '../../utils/format';

/** Build a snake draft order: 1,2,3 then 3,2,1 then 1,2,3 … */
export function buildPickOrder(playerIds: string[], rosterSize: number): string[] {
  const order: string[] = [];
  for (let round = 0; round < rosterSize; round++) {
    const ids = round % 2 === 0 ? playerIds : [...playerIds].reverse();
    order.push(...ids);
  }
  return order;
}

export function newFantasyGame(names: string[], rosterSize: number): FantasyGame {
  const players: FantasyPlayer[] = names
    .map((n) => n.trim())
    .filter(Boolean)
    .map((name) => ({ id: uid(), name, picks: [] }));

  return {
    players,
    draftedSymbols: [],
    pickOrder: buildPickOrder(players.map((p) => p.id), rosterSize),
    currentPick: 0,
    rosterSize,
    status: 'drafting',
    createdAt: Date.now(),
  };
}

export function currentPlayer(game: FantasyGame): FantasyPlayer | null {
  if (game.status !== 'drafting') return null;
  const id = game.pickOrder[game.currentPick];
  return game.players.find((p) => p.id === id) ?? null;
}

/** Human-readable round / pick info for the current selection. */
export function pickInfo(game: FantasyGame): { round: number; pickInRound: number; overall: number } {
  const n = game.players.length;
  const overall = game.currentPick + 1;
  const round = Math.floor(game.currentPick / n) + 1;
  const pickInRound = (game.currentPick % n) + 1;
  return { round, pickInRound, overall };
}

export function isDrafted(game: FantasyGame, symbol: string): boolean {
  return game.draftedSymbols.includes(symbol);
}

export function draftStock(game: FantasyGame, symbol: string, price: number): FantasyGame {
  if (game.status !== 'drafting' || isDrafted(game, symbol)) return game;
  const playerId = game.pickOrder[game.currentPick];
  const players = game.players.map((p) =>
    p.id === playerId
      ? { ...p, picks: [...p.picks, { symbol, draftPrice: price, pickedAt: Date.now() }] }
      : p,
  );
  const currentPick = game.currentPick + 1;
  const status = currentPick >= game.pickOrder.length ? 'complete' : 'drafting';
  return { ...game, players, draftedSymbols: [...game.draftedSymbols, symbol], currentPick, status };
}

/** Undo the most recent pick (lets players fix a mis-click during the draft). */
export function undoLastPick(game: FantasyGame): FantasyGame {
  if (game.currentPick === 0 && game.status === 'drafting') return game;
  const prevPick = game.status === 'complete' ? game.pickOrder.length - 1 : game.currentPick - 1;
  const playerId = game.pickOrder[prevPick];
  let removed: string | undefined;
  const players = game.players.map((p) => {
    if (p.id !== playerId) return p;
    const picks = [...p.picks];
    removed = picks.pop()?.symbol;
    return { ...p, picks };
  });
  return {
    ...game,
    players,
    draftedSymbols: game.draftedSymbols.filter((s) => s !== removed),
    currentPick: prevPick,
    status: 'drafting',
  };
}

export interface PlayerStanding {
  player: FantasyPlayer;
  draftValue: number; // sum of draft prices
  currentValue: number; // sum of current prices
  gain: number;
  gainPercent: number;
  rank: number;
}

/**
 * Standings score each player as an equal-weighted "one share of each pick"
 * portfolio: total current value vs total draft-time value.
 */
export function standings(game: FantasyGame, quotes: QuoteMap): PlayerStanding[] {
  const rows = game.players.map((player) => {
    let draftValue = 0;
    let currentValue = 0;
    for (const pick of player.picks) {
      draftValue += pick.draftPrice;
      currentValue += quotes[pick.symbol]?.price ?? pick.draftPrice;
    }
    const gain = currentValue - draftValue;
    const gainPercent = draftValue === 0 ? 0 : (gain / draftValue) * 100;
    return { player, draftValue, currentValue, gain, gainPercent, rank: 0 };
  });

  rows.sort((a, b) => b.gainPercent - a.gainPercent);
  rows.forEach((r, i) => (r.rank = i + 1));
  return rows;
}
