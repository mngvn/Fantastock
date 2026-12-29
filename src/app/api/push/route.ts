import { z } from 'zod';
import { requireUser } from '@/server/auth';
import { body, route } from '@/server/http';
import { subscribe, subscriptionSchema, unsubscribe } from '@/server/notify';
import { rateLimit } from '@/server/rate-limit';

export const POST = route(async (request) => {
  const user = await requireUser();
  await rateLimit(`push:${user.id}`, 10);
  await subscribe(user.id, await body(request, subscriptionSchema));
});

export const DELETE = route(async (request) => {
  const user = await requireUser();
  await unsubscribe(user.id, (await body(request, z.object({ endpoint: z.string() }))).endpoint);
});
