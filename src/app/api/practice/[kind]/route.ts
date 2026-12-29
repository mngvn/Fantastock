import { requireUser } from '@/server/auth';
import { AppError } from '@/server/errors';
import { body, route } from '@/server/http';
import {
  getPractice,
  kindSchema,
  practiceCommand,
  practiceCommandSchema,
  type Kind,
} from '@/server/practice';
import { rateLimit } from '@/server/rate-limit';

export const maxDuration = 60;

function kind(value: string): Kind {
  const parsed = kindSchema.safeParse(value);
  if (!parsed.success) throw new AppError(404, 'That market does not exist.');
  return parsed.data;
}

export const GET = route<{ kind: string }>(async (_request, params) =>
  getPractice((await requireUser()).id, kind(params.kind)),
);

export const POST = route<{ kind: string }>(async (request, params) => {
  const user = await requireUser();
  await rateLimit(`practice:${user.id}`, 60);
  return practiceCommand(user.id, kind(params.kind), await body(request, practiceCommandSchema));
});
