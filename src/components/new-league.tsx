'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { LeagueSettings } from '@/game/league/state';
import { api } from '@/lib/api';
import { SettingsFields } from './league/settings-form';
import { Choices, ErrorNote, useAction } from './ui';

export function NewLeague({ liveAvailable }: { liveAvailable: boolean }) {
  const router = useRouter();
  const [settings, setSettings] = useState<LeagueSettings>({
    name: '',
    market: liveAvailable ? 'live' : 'sandbox',
    weeks: 4,
    playoffTeams: 4,
    pickSeconds: 60,
  });
  const { busy, error, run } = useAction();
  return (
    <form
      className="max-w-2xl space-y-7"
      onSubmit={(e) => {
        e.preventDefault();
        void run(async () => {
          const { id } = await api<{ id: string }>('leagues', 'POST', settings);
          router.push(`/league/${id}`);
        });
      }}
    >
      {liveAvailable ? (
        <Choices
          legend="Market"
          name="market"
          value={settings.market}
          onChange={(market) => setSettings({ ...settings, market })}
          options={[
            {
              id: 'live',
              name: 'Live market',
              blurb: 'Real prices. A season takes five to eight weeks.',
            },
            {
              id: 'sandbox',
              name: 'Sandbox market',
              blurb: 'Made-up prices and news. Play a whole season in one evening.',
            },
          ]}
        />
      ) : (
        <p className="border-l-4 border-flash bg-wash px-4 py-3">
          <b>This will be a sandbox league.</b> Prices and news are made up, and you move the days
          forward, so a whole season fits in one evening. Live leagues open once live prices are set
          up on this server.
        </p>
      )}
      <SettingsFields value={settings} onChange={setSettings} />
      <button className="btn btn-primary px-8 py-3 text-xl" disabled={busy}>
        Create league
      </button>
      <ErrorNote>{error}</ErrorNote>
    </form>
  );
}
