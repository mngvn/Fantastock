import { z } from 'zod';
import { requireUser } from '@/server/auth';
import { body, route } from '@/server/http';
import { finishLesson } from '@/server/practice';

const schema = z.object({ id: z.string().max(20), answer: z.number().int() });

export const POST = route(async (request) => {
  const user = await requireUser();
  const { id, answer } = await body(request, schema);
  return finishLesson(user.id, id, answer);
});
