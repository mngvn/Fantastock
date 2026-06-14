import type { ClassicGame, Holding, QuoteMap, Transaction } from '../../types';
import { uid } from '../../utils/format';

export function newClassicGame(startingCash: number): ClassicGame {
  return {
    startingCash,
    cash: startingCash,
    holdings: [],
    transactions: [],
    createdAt: Date.now(),
  };
}

export function holdingFor(game: ClassicGame, symbol: string): Holding | undefined {
  return game.holdings.find((h) => h.symbol === symbol);
}

/** Cost of buying `shares` at `price` (no commissions in this game). */
export function tradeCost(shares: number, price: number): number {
  return shares * price;
}

export interface TradeResult {
  ok: boolean;
  error?: string;
  game?: ClassicGame;
}

export function buy(game: ClassicGame, symbol: string, shares: number, price: number): TradeResult {
  if (!Number.isFinite(shares) || shares <= 0) {
    return { ok: false, error: 'Enter a share count greater than zero.' };
  }
  const cost = tradeCost(shares, price);
  if (cost > game.cash + 1e-9) {
    return { ok: false, error: 'Not enough cash for this order.' };
  }

  const existing = holdingFor(game, symbol);
  let holdings: Holding[];
  if (existing) {
    const totalShares = existing.shares + shares;
    const avgCost = (existing.avgCost * existing.shares + cost) / totalShares;
    holdings = game.holdings.map((h) =>
      h.symbol === symbol ? { ...h, shares: totalShares, avgCost } : h,
    );
  } else {
    holdings = [...game.holdings, { symbol, shares, avgCost: price }];
  }

  const tx: Transaction = { id: uid(), symbol, type: 'buy', shares, price, timestamp: Date.now() };
  return {
    ok: true,
    game: { ...game, cash: game.cash - cost, holdings, transactions: [tx, ...game.transactions] },
  };
}

export function sell(game: ClassicGame, symbol: string, shares: number, price: number): TradeResult {
  if (!Number.isFinite(shares) || shares <= 0) {
    return { ok: false, error: 'Enter a share count greater than zero.' };
  }
  const existing = holdingFor(game, symbol);
  if (!existing || existing.shares < shares) {
    return { ok: false, error: 'You don’t own that many shares.' };
  }

  const proceeds = tradeCost(shares, price);
  const remaining = existing.shares - shares;
  const holdings =
    remaining > 0
      ? game.holdings.map((h) => (h.symbol === symbol ? { ...h, shares: remaining } : h))
      : game.holdings.filter((h) => h.symbol !== symbol);

  const tx: Transaction = { id: uid(), symbol, type: 'sell', shares, price, timestamp: Date.now() };
  return {
    ok: true,
    game: { ...game, cash: game.cash + proceeds, holdings, transactions: [tx, ...game.transactions] },
  };
}

export interface PortfolioSummary {
  cash: number;
  investedValue: number; // current market value of holdings
  totalValue: number;
  totalPL: number; // vs starting cash
  totalPLPercent: number;
}

export function summarize(game: ClassicGame, quotes: QuoteMap): PortfolioSummary {
  let investedValue = 0;
  for (const h of game.holdings) {
    const q = quotes[h.symbol];
    if (q) investedValue += q.price * h.shares;
  }
  const totalValue = game.cash + investedValue;
  const totalPL = totalValue - game.startingCash;
  const totalPLPercent = game.startingCash === 0 ? 0 : (totalPL / game.startingCash) * 100;
  return { cash: game.cash, investedValue, totalValue, totalPL, totalPLPercent };
}

export interface HoldingRow {
  holding: Holding;
  price: number;
  marketValue: number;
  costBasis: number;
  pl: number;
  plPercent: number;
}

export function holdingRows(game: ClassicGame, quotes: QuoteMap): HoldingRow[] {
  return game.holdings.map((holding) => {
    const price = quotes[holding.symbol]?.price ?? holding.avgCost;
    const marketValue = price * holding.shares;
    const costBasis = holding.avgCost * holding.shares;
    const pl = marketValue - costBasis;
    const plPercent = costBasis === 0 ? 0 : (pl / costBasis) * 100;
    return { holding, price, marketValue, costBasis, pl, plPercent };
  });
}
