import { leagueSettingsSchema } from '@/game/league/state';
import { requireUser } from '@/server/auth';
import { body, route } from '@/server/http';
import { createLeague } from '@/server/leagues';
import { rateLimit } from '@/server/rate-limit';

export const maxDuration = 60;

export const POST = route(async (request) => {
  const user = await requireUser();
  await rateLimit(`create:${user.id}`, 5);
  return { id: await createLeague(user, await body(request, leagueSettingsSchema)) };
});
