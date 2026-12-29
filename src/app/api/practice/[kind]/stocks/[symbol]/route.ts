import { requireUser } from '@/server/auth';
import { route } from '@/server/http';
import { practiceHistory } from '@/server/practice';

export const GET = route<{ kind: string; symbol: string }>(async (_request, params) =>
  practiceHistory(
    (await requireUser()).id,
    params.kind === 'live' ? 'live' : 'sandbox',
    params.symbol,
  ),
);
