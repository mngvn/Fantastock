'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { LeagueCommand } from '@/game/league/league';
import { api, messageOf } from '@/lib/api';
import { browserSupabase } from '@/lib/supabase-browser';
import type { LeagueBoard, Snapshot } from '@/server/leagues';

const LOCAL_POLL_MS = 1_500;
const CLOUD_POLL_MS = 12_000;
/** During a draft someone has to notice that the clock ran out, so everyone looks often. */
const DRAFT_POLL_MS = 2_000;

/**
 * The browser's copy of a league. The server owns the truth: this fetches a newer version
 * when told about one, polls slowly as a safety net, and never goes back to an older version.
 */
export function useLeague(initial: Snapshot) {
  const [snapshot, setSnapshot] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);
  const [busy, setBusy] = useState(false);
  const version = useRef(initial.version);
  const { id } = initial;

  const accept = useCallback((next: Snapshot) => {
    if (next.version < version.current) return;
    version.current = next.version;
    setSnapshot(next);
  }, []);

  const refresh = useCallback(async () => {
    try {
      const next = await api<Snapshot | { unchanged: true }>(
        `leagues/${id}?since=${version.current}`,
      );
      if (!('unchanged' in next)) accept(next);
      setOffline(false);
    } catch {
      setOffline(true);
    }
  }, [id, accept]);

  const drafting = snapshot.view.phase === 'draft';
  useEffect(() => {
    const live = browserSupabase();
    const channel = live
      ?.channel(`league:${id}`)
      .on('broadcast', { event: 'changed' }, () => void refresh())
      .subscribe();
    const every = live ? (drafting ? DRAFT_POLL_MS : CLOUD_POLL_MS) : LOCAL_POLL_MS;
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') void refresh();
    }, every);
    const wake = () => document.visibilityState === 'visible' && void refresh();
    document.addEventListener('visibilitychange', wake);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', wake);
      if (channel) void live!.removeChannel(channel);
    };
  }, [id, refresh, drafting]);

  /** Send one command. Resolves to whether it worked; a failure is shown to the player. */
  const send = useCallback(
    async (command: LeagueCommand): Promise<boolean> => {
      setBusy(true);
      setError(null);
      try {
        accept(await api<Snapshot>(`leagues/${id}/commands`, 'POST', command));
        return true;
      } catch (e) {
        setError(messageOf(e));
        return false;
      } finally {
        setBusy(false);
      }
    },
    [id, accept],
  );

  return { snapshot, send, busy, error, setError, offline };
}

export type Send = ReturnType<typeof useLeague>['send'];

const LIVE_PRICES_MS = 60_000;

/** Prices and running scores. Sandbox prices only move with the league; live ones by the minute. */
export function useBoard(id: string, version: number, live: boolean, initial: LeagueBoard) {
  const [board, setBoard] = useState(initial);
  const first = useRef(true);
  const load = useCallback(async () => {
    try {
      setBoard(await api<LeagueBoard>(`leagues/${id}/board`));
    } catch {
      // The last prices stay on screen, with their time.
    }
  }, [id]);
  useEffect(() => {
    if (first.current) first.current = false;
    else void load();
  }, [version, load]);
  useEffect(() => {
    if (!live) return;
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') void load();
    }, LIVE_PRICES_MS);
    return () => clearInterval(timer);
  }, [live, load]);
  return board;
}
