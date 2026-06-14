// Shared domain types for Fantastock.

/** A tradable stock in the game's universe. */
export interface Stock {
  symbol: string;
  name: string;
  sector: string;
  /** Reference price used to seed the simulated market fallback. */
  basePrice: number;
}

/** A live (or simulated) price snapshot for a single symbol. */
export interface Quote {
  symbol: string;
  price: number;
  /** Absolute change vs the previous close. */
  change: number;
  /** Percentage change vs the previous close. */
  changePercent: number;
  previousClose: number;
  /** True when this quote came from the simulated market, not a real API. */
  simulated: boolean;
}

export type QuoteMap = Record<string, Quote>;

// ---------------------------------------------------------------------------
// Classic trading mode
// ---------------------------------------------------------------------------

export interface Holding {
  symbol: string;
  shares: number;
  /** Average cost basis per share. */
  avgCost: number;
}

export interface Transaction {
  id: string;
  symbol: string;
  type: 'buy' | 'sell';
  shares: number;
  price: number;
  timestamp: number;
}

export interface ClassicGame {
  startingCash: number;
  cash: number;
  holdings: Holding[];
  transactions: Transaction[];
  createdAt: number;
}

// ---------------------------------------------------------------------------
// Fantasy draft mode
// ---------------------------------------------------------------------------

export interface DraftPick {
  symbol: string;
  /** Price recorded at the moment the stock was drafted. */
  draftPrice: number;
  pickedAt: number;
}

export interface FantasyPlayer {
  id: string;
  name: string;
  picks: DraftPick[];
}

export type FantasyStatus = 'setup' | 'drafting' | 'complete';

export interface FantasyGame {
  players: FantasyPlayer[];
  /** Symbols already taken, for quick lookup. */
  draftedSymbols: string[];
  /** Player ids in pick order for the whole draft (snake-expanded). */
  pickOrder: string[];
  /** Index into pickOrder for whose turn it is. */
  currentPick: number;
  rosterSize: number;
  status: FantasyStatus;
  createdAt: number;
}
