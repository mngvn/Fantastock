import { z } from 'zod';
import { requireUser } from '@/server/auth';
import { body, route } from '@/server/http';
import { join } from '@/server/leagues';
import { rateLimit } from '@/server/rate-limit';

const schema = z.object({ code: z.string().trim().min(1).max(20) });

export const POST = route(async (request) => {
  const user = await requireUser();
  // Slow enough that codes cannot be guessed.
  await rateLimit(`join:${user.id}`, 10);
  return { id: await join(user, (await body(request, schema)).code) };
});
