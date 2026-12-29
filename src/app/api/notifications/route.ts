import { requireUser } from '@/server/auth';
import { route } from '@/server/http';
import { listNotifications, markRead } from '@/server/notify';

export const GET = route(async () => listNotifications((await requireUser()).id));

/** Mark everything as read. */
export const POST = route(async () => markRead((await requireUser()).id));
