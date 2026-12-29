'use client';

import type { LeagueSettings } from '@/game/league/state';
import { Choices, Field } from '../ui';

export function SettingsFields({
  value,
  onChange,
  onlyName = false,
}: {
  value: LeagueSettings;
  onChange: (next: LeagueSettings) => void;
  onlyName?: boolean;
}) {
  const set = (part: Partial<LeagueSettings>) => onChange({ ...value, ...part });
  return (
    <>
      <Field label="League name">
        <input
          className="field"
          maxLength={40}
          required
          value={value.name}
          onChange={(e) => set({ name: e.target.value })}
        />
      </Field>
      {!onlyName && (
        <>
          <Choices
            legend="Regular season"
            name="weeks"
            columns="grid-cols-3"
            value={String(value.weeks)}
            onChange={(v) => set({ weeks: Number(v) })}
            options={[4, 5, 6].map((n) => ({ id: String(n), name: `${n} weeks` }))}
          />
          <Choices
            legend="Playoffs"
            name="playoffs"
            value={String(value.playoffTeams)}
            onChange={(v) => set({ playoffTeams: v === '2' ? 2 : 4 })}
            options={[
              { id: '2', name: 'Top two', blurb: 'One more week: a final.' },
              { id: '4', name: 'Top four', blurb: 'Two more weeks: semifinals, then a final.' },
            ]}
          />
          <Choices
            legend="Time for each draft pick"
            name="seconds"
            columns="grid-cols-2 sm:grid-cols-4"
            value={String(value.pickSeconds)}
            onChange={(v) => set({ pickSeconds: Number(v) })}
            options={[30, 45, 60, 90].map((n) => ({ id: String(n), name: `${n} seconds` }))}
          />
        </>
      )}
    </>
  );
}
