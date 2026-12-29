import { createHash, timingSafeEqual } from 'node:crypto';
import { env } from '@/server/env';
import { AppError } from '@/server/errors';
import { route } from '@/server/http';
import { advanceDueLeagues } from '@/server/leagues';
import { refreshPrices } from '@/server/market-data';

export const maxDuration = 300;

const digest = (value: string) => createHash('sha256').update(value).digest();

/** Runs on a schedule (see vercel.json), so weeks are scored even if nobody is looking. */
export const GET = route(async (request) => {
  const { CRON_SECRET } = env();
  const given = request.headers.get('authorization') ?? '';
  if (!CRON_SECRET || !timingSafeEqual(digest(given), digest(`Bearer ${CRON_SECRET}`)))
    throw new AppError(401, 'Not allowed.');
  await refreshPrices();
  return { leagues: await advanceDueLeagues() };
});
