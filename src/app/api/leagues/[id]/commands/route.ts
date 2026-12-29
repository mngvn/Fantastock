import { commandSchema } from '@/game/league/league';
import { requireUser } from '@/server/auth';
import { body, id, route } from '@/server/http';
import { command } from '@/server/leagues';
import { rateLimit } from '@/server/rate-limit';

export const POST = route<{ id: string }>(async (request, params) => {
  const user = await requireUser();
  await rateLimit(`command:${user.id}`, 90);
  return command(id(params.id), user, await body(request, commandSchema));
});
