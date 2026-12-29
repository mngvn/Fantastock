'use client';

import { useMemo, useState } from 'react';
import { roundName } from '@/lib/format';
import type { LeagueBoard, Snapshot } from '@/server/leagues';
import { StockDialog } from '../stock-dialog';
import { ErrorNote } from '../ui';
import { LeagueContext, type LeagueContext as Context } from './context';
import { DraftRoom, StockQueueButton } from './draft-room';
import { FeedTab } from './feed';
import { Lobby } from './lobby';
import { MatchupTab, RecapCard } from './matchup';
import { MyTeamTab } from './my-team';
import { ClaimForm, PlayersTab, TradeDialog } from './players';
import { LeagueTab, Trophies } from './standings';
import { useBoard, useLeague } from './use-league';

type Tab = 'play' | 'team' | 'players' | 'league' | 'chat';

function Finished({ view, isCommissioner, send, busy }: Context) {
  return (
    <div className="space-y-8">
      <RecapCard />
      <Trophies />
      {isCommissioner ? (
        <div className="flex flex-wrap items-center gap-4">
          <button
            className="btn btn-primary px-7 py-3 text-xl"
            disabled={busy}
            onClick={() => void send({ type: 'newSeason' })}
          >
            Start season {view.season + 1}
          </button>
          <p className="text-dim">Same league, new draft. Last place picks first.</p>
        </div>
      ) : (
        <p className="text-dim">The commissioner can start another season.</p>
      )}
    </div>
  );
}

const STATUS = { lobby: 'Waiting to draft', draft: 'Draft in progress', finished: 'Season over' };

export function LeagueApp({ initial, prices }: { initial: Snapshot; prices: LeagueBoard }) {
  const { snapshot, send, busy, error, setError, offline } = useLeague(initial);
  const { view, you, id } = snapshot;
  const live = view.settings.market === 'live';
  const board = useBoard(id, snapshot.version, live, prices);
  const [tab, setTab] = useState<Tab>('play');
  const [stock, setStock] = useState<string | null>(null);
  const [trade, setTrade] = useState<{ team: string; symbol?: string } | null>(null);

  const context = useMemo<Context>(() => {
    const teams = new Map(view.teams.map((t) => [t.id, t]));
    return {
      snapshot,
      view,
      board,
      you,
      busy,
      error,
      send,
      isCommissioner: view.commissionerId === you,
      team: (key) => teams.get(key)!,
      owner: new Map(Object.entries(view.rosters).flatMap(([t, list]) => list.map((s) => [s, t]))),
      openStock: (symbol) => {
        setError(null);
        setStock(symbol);
      },
      openTrade: (team, symbol) => {
        setError(null);
        setStock(null);
        setTrade({ team, symbol });
      },
    };
  }, [snapshot, view, board, you, busy, error, send, setError]);

  const { weeks, playoffTeams } = view.settings;
  const inSeason = view.phase === 'season';
  const tabs: { id: Tab; name: string }[] = [
    {
      id: 'play',
      name: { lobby: 'Lobby', draft: 'Draft', season: 'Matchup', finished: 'Season' }[view.phase],
    },
    ...(inSeason
      ? ([
          { id: 'team', name: 'My team' },
          { id: 'players', name: 'Players' },
        ] as const)
      : []),
    { id: 'league', name: 'League' },
    { id: 'chat', name: 'Chat' },
  ];
  const shown = tabs.some((t) => t.id === tab) ? tab : 'play';
  const waiting = view.trades.filter((t) => t.status === 'open' && t.to === you).length;
  const go = (next: Tab) => {
    setTab(next);
    setError(null);
  };
  const holder = stock ? context.owner.get(stock) : undefined;

  return (
    <LeagueContext value={context}>
      <div className="on-colour bg-brand text-white">
        <div className="page pt-5">
          <div className="flex flex-wrap items-baseline justify-between gap-x-6">
            <h1 className="text-4xl sm:text-5xl">{view.settings.name}</h1>
            <p>
              {live ? 'Live market' : 'Sandbox market'}, season {view.season}.{' '}
              {view.phase === 'season'
                ? roundName(view.week!.round, weeks, playoffTeams)
                : STATUS[view.phase]}
            </p>
          </div>
          <div role="tablist" aria-label="League" className="mt-4 flex relative overflow-x-auto">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                id={`tab-${t.id}`}
                aria-selected={shown === t.id}
                aria-controls="panel"
                tabIndex={shown === t.id ? 0 : -1}
                onClick={() => go(t.id)}
                onKeyDown={(e) => {
                  const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
                  if (!step) return;
                  const at = tabs.findIndex((x) => x.id === shown);
                  const next = tabs[(at + step + tabs.length) % tabs.length]!;
                  go(next.id);
                  document.getElementById(`tab-${next.id}`)?.focus();
                }}
                className={`min-h-12 flex-1 px-1.5 font-display text-xl sm:text-2xl font-extrabold whitespace-nowrap sm:flex-none sm:px-6 ${shown === t.id ? 'bg-paper text-ink' : 'hover:bg-white/15'}`}
              >
                {t.name}
                {t.id === 'team' && waiting > 0 && (
                  <span className="num ml-1.5 bg-flash px-1.5 text-ink">
                    {waiting}
                    <span className="sr-only"> trade offers</span>
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
      </div>
      <main id="panel" role="tabpanel" aria-labelledby={`tab-${shown}`} className="page pt-7">
        {offline && (
          <p role="status" className="mb-4 bg-flash px-3 py-2 font-medium">
            Connection lost. Trying again.
          </p>
        )}
        {error && (
          <div className="mb-4">
            <ErrorNote>{error}</ErrorNote>
          </div>
        )}
        {shown === 'play' && view.phase === 'lobby' && <Lobby />}
        {shown === 'play' && view.phase === 'draft' && <DraftRoom />}
        {shown === 'play' && inSeason && <MatchupTab onLineup={() => go('team')} />}
        {shown === 'play' && view.phase === 'finished' && <Finished {...context} />}
        {shown === 'team' && <MyTeamTab />}
        {shown === 'players' && <PlayersTab />}
        {shown === 'league' && <LeagueTab />}
        {shown === 'chat' && <FeedTab />}
      </main>
      {stock && (
        <StockDialog
          key={stock}
          symbol={stock}
          board={board}
          source={`leagues/${id}`}
          onClose={() => setStock(null)}
        >
          {error && (
            <div className="mb-3">
              <ErrorNote>{error}</ErrorNote>
            </div>
          )}
          {inSeason && !holder && <ClaimForm symbol={stock} onDone={() => setStock(null)} />}
          {inSeason && holder && holder !== you && (
            <div className="flex flex-wrap items-center gap-4">
              <p>{context.team(holder).name} have this one.</p>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => context.openTrade(holder, stock)}
              >
                Offer a trade
              </button>
            </div>
          )}
          {holder === you && <p>This one is on your team.</p>}
          {(view.phase === 'lobby' || view.phase === 'draft') && !holder && (
            <StockQueueButton symbol={stock} />
          )}
        </StockDialog>
      )}
      {trade && (
        <TradeDialog
          key={`${trade.team}${trade.symbol}`}
          to={trade.team}
          symbol={trade.symbol}
          onClose={() => setTrade(null)}
        />
      )}
    </LeagueContext>
  );
}
