import { requireUser } from '@/server/auth';
import { id, route } from '@/server/http';
import { getHistory } from '@/server/leagues';

export const GET = route<{ id: string; symbol: string }>(async (_request, params) =>
  getHistory(id(params.id), (await requireUser()).id, params.symbol),
);
