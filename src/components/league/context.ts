'use client';

import { createContext, useContext } from 'react';
import type { Team } from '@/game/league/state';
import type { LeagueBoard, Snapshot } from '@/server/leagues';
import type { Send } from './use-league';

export interface LeagueContext {
  snapshot: Snapshot;
  view: Snapshot['view'];
  board: LeagueBoard;
  you: string;
  isCommissioner: boolean;
  busy: boolean;
  /** Why the last move was refused. */
  error: string | null;
  send: Send;
  team: (id: string) => Team;
  /** Symbol to the id of the team that holds it. */
  owner: Map<string, string>;
  openStock: (symbol: string) => void;
  /** Start a trade with a team, perhaps for one stock in particular. */
  openTrade: (team: string, symbol?: string) => void;
}

export const LeagueContext = createContext<LeagueContext | null>(null);

export function useLeagueContext(): LeagueContext {
  const context = useContext(LeagueContext);
  if (!context) throw new Error('Used outside a league');
  return context;
}
