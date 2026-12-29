import { requireUser } from '@/server/auth';
import { id, route } from '@/server/http';
import { getBoard } from '@/server/leagues';

export const maxDuration = 60;

export const GET = route<{ id: string }>(async (_request, params) =>
  getBoard(id(params.id), (await requireUser()).id),
);
