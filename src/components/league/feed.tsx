'use client';

import { useEffect, useRef, useState } from 'react';
import { REACTIONS, type FeedItem } from '@/game/league/state';
import { Crest } from '../team';
import { When } from '../when';
import { useLeagueContext } from './context';

function Item({ item }: { item: FeedItem }) {
  const { team, you, view, send } = useLeagueContext();
  const [choosing, setChoosing] = useState(false);
  const from = item.team && view.teams.some((t) => t.id === item.team) ? team(item.team) : null;
  const used = Object.entries(item.reactions);
  return (
    <li className="flex gap-3 py-3">
      {from ? (
        <Crest team={from} size={34} />
      ) : (
        <span aria-hidden className="mt-1 h-6 w-8.5 shrink-0 -skew-x-12 bg-flash" />
      )}
      <div className="min-w-0 flex-1">
        <p className="text-[0.94rem] text-dim">
          {from && item.kind === 'chat' && <b className="mr-2 text-ink">{from.name}</b>}
          <When at={item.at} />
        </p>
        <p className={`wrap-anywhere ${item.kind === 'chat' ? '' : 'font-bold'}`}>
          {from && (item.kind === 'move' || item.kind === 'trade') && `${from.name} `}
          {item.text}
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-1.5">
          {used.map(([emoji, who]) => (
            <button
              key={emoji}
              type="button"
              aria-pressed={who.includes(you)}
              aria-label={`${emoji}, ${who.length}`}
              className={`min-h-8 px-2 ${who.includes(you) ? 'bg-brand/15 ring-2 ring-brand ring-inset' : 'bg-wash'}`}
              onClick={() =>
                void send({
                  type: 'react',
                  id: item.id,
                  emoji: emoji as (typeof REACTIONS)[number],
                })
              }
            >
              {emoji} <span className="num">{who.length}</span>
            </button>
          ))}
          {choosing ? (
            REACTIONS.filter((e) => !item.reactions[e]).map((emoji) => (
              <button
                key={emoji}
                type="button"
                className="min-h-8 bg-wash px-2 hover:bg-line"
                aria-label={`React with ${emoji}`}
                onClick={() => {
                  setChoosing(false);
                  void send({ type: 'react', id: item.id, emoji });
                }}
              >
                {emoji}
              </button>
            ))
          ) : (
            <button
              type="button"
              className="min-h-8 px-1 text-[0.94rem] text-dim underline underline-offset-4"
              onClick={() => setChoosing(true)}
            >
              React
            </button>
          )}
        </div>
      </div>
    </li>
  );
}

export function FeedTab() {
  const { view, send, busy } = useLeagueContext();
  const [text, setText] = useState('');
  const [onlyChat, setOnlyChat] = useState(false);
  const end = useRef<HTMLLIElement>(null);
  const items = view.feed.filter((f) => !onlyChat || f.kind === 'chat').slice(-120);
  const latest = items.at(-1)?.id;
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'nearest' });
  }, [latest]);
  return (
    <section className="max-w-2xl">
      <div className="flex items-end justify-between gap-3">
        <h2 className="text-4xl">League chat</h2>
        <label className="flex min-h-11 cursor-pointer items-center gap-2.5 font-bold">
          <input
            type="checkbox"
            className="size-5 accent-brand"
            checked={onlyChat}
            onChange={(e) => setOnlyChat(e.target.checked)}
          />
          Messages only
        </label>
      </div>
      {items.length === 0 ? (
        <p className="py-8 text-dim">Nothing yet. Somebody has to start the trash talk.</p>
      ) : (
        <ul className="rows max-h-[60dvh] relative overflow-y-auto" aria-live="polite">
          {items.map((item) => (
            <Item key={item.id} item={item} />
          ))}
          <li ref={end} />
        </ul>
      )}
      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void send({ type: 'say', text }).then((ok) => ok && setText(''));
        }}
      >
        <input
          className="field"
          aria-label="Message"
          placeholder="Say something"
          maxLength={500}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <button className="btn btn-primary" disabled={busy || !text.trim()}>
          Send
        </button>
      </form>
    </section>
  );
}
