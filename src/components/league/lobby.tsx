'use client';

import { useState } from 'react';
import { MAX_TEAMS, MIN_TEAMS, ROSTER_SIZE } from '@/game/league/state';
import { kitOf } from '@/lib/kits';
import { Crest } from '../team';
import { Dialog } from '../ui';
import { useLeagueContext } from './context';
import { QueueEditor, StockQueueButton } from './draft-room';
import { TeamEditor } from './my-team';
import { SettingsFields } from './settings-form';
import { RANKED } from '@/game/league/bots';
import { StockTable } from '../stock-table';

export function Invite() {
  const { snapshot } = useLeagueContext();
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    const link = `${window.location.origin}/join/${snapshot.code}`;
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches)
        await navigator.share({ title: snapshot.view.settings.name, url: link });
      else {
        await navigator.clipboard.writeText(link);
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
      }
    } catch {
      // Closing the share sheet is not a failure, and the code is on screen either way.
    }
  };
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
      <div>
        <p>Invite code</p>
        <p className="score text-5xl tracking-wide">{snapshot.code}</p>
      </div>
      <button type="button" className="btn btn-flash" onClick={() => void copy()}>
        {copied ? 'Link copied' : 'Share invite link'}
      </button>
    </div>
  );
}

function SettingsDialog({ onClose }: { onClose: () => void }) {
  const { view, send, busy } = useLeagueContext();
  const [settings, setSettings] = useState(view.settings);
  return (
    <Dialog title="League settings" onClose={onClose}>
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          void send({ type: 'updateSettings', settings }).then((ok) => ok && onClose());
        }}
      >
        <SettingsFields value={settings} onChange={setSettings} onlyName={view.phase !== 'lobby'} />
        <button className="btn btn-primary" disabled={busy}>
          Save
        </button>
      </form>
    </Dialog>
  );
}

export function SettingsButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="btn" onClick={() => setOpen(true)}>
        League settings
      </button>
      {open && <SettingsDialog onClose={() => setOpen(false)} />}
    </>
  );
}

export function Lobby() {
  const { view, you, send, busy, isCommissioner, board, openStock } = useLeagueContext();
  const [editing, setEditing] = useState(false);
  const count = view.teams.length;
  const fill = Math.max(MIN_TEAMS, count + (count % 2)) - count;
  const { weeks, playoffTeams, pickSeconds, market } = view.settings;
  return (
    <div className="space-y-10">
      <section className="on-colour -mx-4 flex flex-wrap items-center justify-between gap-6 bg-brand px-4 py-6 text-white sm:mx-0 sm:px-7">
        <Invite />
        {isCommissioner ? (
          <div className="max-w-xs">
            <button
              className="btn btn-flash w-full px-8 py-3 text-xl"
              disabled={busy}
              onClick={() => void send({ type: 'startDraft' })}
            >
              Start the draft
            </button>
            <p className="mt-2">
              {fill > 0
                ? `${fill} computer ${fill === 1 ? 'team' : 'teams'} will join to fill the league.`
                : 'Everyone gets a pick in turn, so make sure they are here.'}
            </p>
          </div>
        ) : (
          <p className="max-w-xs text-lg">The commissioner starts the draft when everyone is in.</p>
        )}
      </section>

      <section>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="text-4xl">
            Teams{' '}
            <span className="text-dim">
              {count} of {MAX_TEAMS}
            </span>
          </h2>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn" onClick={() => setEditing(true)}>
              Your name and colours
            </button>
            {isCommissioner && (
              <>
                <button
                  className="btn"
                  disabled={busy || count >= MAX_TEAMS}
                  onClick={() => void send({ type: 'addBot' })}
                >
                  Add a computer team
                </button>
                <SettingsButton />
              </>
            )}
          </div>
        </div>
        <ul className="mt-4 grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
          {view.teams.map((t) => (
            <li
              key={t.id}
              className="flex items-center gap-3 px-4 py-4"
              style={{
                color: kitOf(t.kit).text,
                background: `linear-gradient(112deg, ${kitOf(t.kit).shirt} 88%, ${kitOf(t.kit).trim} 88%)`,
              }}
            >
              <Crest team={t} size={46} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-display text-3xl leading-none font-extrabold">
                  {t.name}
                </p>
                <p className="truncate">
                  {t.id === you ? 'You' : t.manager}
                  {t.bot && ' (computer)'}
                  {t.id === view.commissionerId && ', commissioner'}
                </p>
              </div>
              {isCommissioner && t.id !== you && (
                <button
                  className="btn btn-small mr-6"
                  disabled={busy}
                  onClick={() => void send({ type: 'removeTeam', team: t.id })}
                >
                  Remove<span className="sr-only"> {t.name}</span>
                </button>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section className="max-w-prose space-y-2">
        <h2 className="text-3xl">How this league works</h2>
        <p>
          You take turns drafting until everyone has {ROSTER_SIZE} stocks. Nobody can own the same
          one. Each week you start five, name one of them captain for double points, and pick one to
          bet against. One percent is one point.
        </p>
        <p>
          The season is {weeks} weeks, then the top {playoffTeams === 2 ? 'two' : 'four'} play off.
          Picks take up to {pickSeconds} seconds.{' '}
          {market === 'live'
            ? 'Scores follow the real market, Monday to Friday.'
            : 'This is a sandbox league with made-up prices, so the commissioner can play a week in minutes.'}
        </p>
      </section>

      <div className="grid items-start gap-9 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <section className="order-2 lg:order-1">
          <h2 className="mb-3 text-3xl">Scout before the draft</h2>
          <StockTable
            board={board}
            order={RANKED}
            onOpen={openStock}
            action={(s) => <StockQueueButton symbol={s} />}
          />
        </section>
        <aside className="order-1 lg:order-2">
          <h2 className="mb-1 text-3xl">Your queue</h2>
          <QueueEditor />
        </aside>
      </div>
      {editing && <TeamEditor onClose={() => setEditing(false)} />}
    </div>
  );
}
