'use client';

import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { ErrorNote, useAction } from './ui';

export function JoinNow({ code }: { code: string }) {
  const router = useRouter();
  const { busy, error, run } = useAction();
  return (
    <div className="max-w-md space-y-3">
      <button
        className="btn btn-flash"
        disabled={busy}
        onClick={() =>
          void run(async () => {
            const { id } = await api<{ id: string }>('leagues/join', 'POST', { code });
            router.push(`/league/${id}`);
          })
        }
      >
        Join the league
      </button>
      <ErrorNote>{error}</ErrorNote>
    </div>
  );
}
