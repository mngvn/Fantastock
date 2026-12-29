import 'server-only';
import { and, desc, eq, inArray, lt, sql } from 'drizzle-orm';
import { sendNotification } from 'web-push';
import { z } from 'zod';
import type { Notice } from '@/game/league/league';
import { db } from './db/client';
import { notifications, pushSubscriptions } from './db/schema';
import { env } from './env';

/** Browsers name the address to push to, so only the real push services are accepted. */
const PUSH_HOSTS = [
  /^fcm\.googleapis\.com$/,
  /^updates\.push\.services\.mozilla\.com$/,
  /^([a-z0-9-]+\.)*push\.apple\.com$/,
  /^([a-z0-9-]+\.)*notify\.windows\.com$/,
];

export const subscriptionSchema = z.object({
  endpoint: z
    .url()
    .max(1000)
    .refine((value) => {
      const url = new URL(value);
      return url.protocol === 'https:' && PUSH_HOSTS.some((host) => host.test(url.hostname));
    }),
  keys: z.object({ p256dh: z.string().max(200), auth: z.string().max(100) }),
});
type Subscription = z.infer<typeof subscriptionSchema>;

export const pushKey = (): string | null => {
  const e = env();
  return e.VAPID_PUBLIC_KEY && e.VAPID_PRIVATE_KEY && e.VAPID_SUBJECT ? e.VAPID_PUBLIC_KEY : null;
};

export async function subscribe(userId: string, { endpoint, keys }: Subscription): Promise<void> {
  await (
    await db()
  )
    .insert(pushSubscriptions)
    .values({ endpoint, userId, ...keys })
    .onConflictDoUpdate({ target: pushSubscriptions.endpoint, set: { userId, ...keys } });
}

export async function unsubscribe(userId: string, endpoint: string): Promise<void> {
  await (
    await db()
  )
    .delete(pushSubscriptions)
    .where(and(eq(pushSubscriptions.endpoint, endpoint), eq(pushSubscriptions.userId, userId)));
}

const KEEP_DAYS = 45;

/** Record notices for the bell, then push them. A failed push never fails the move behind it. */
export async function deliver(leagueId: string, league: string, notices: Notice[]): Promise<void> {
  const rows = notices.flatMap((n) =>
    n.to.map((userId) => ({ userId, leagueId, kind: n.kind, text: n.text })),
  );
  if (rows.length === 0) return;
  const database = await db();
  await database.insert(notifications).values(rows);
  await database
    .delete(notifications)
    .where(lt(notifications.createdAt, sql`now() - make_interval(days => ${KEEP_DAYS})`));
  if (!pushKey()) return;

  const e = env();
  const people = [...new Set(rows.map((r) => r.userId))];
  const devices = await database
    .select()
    .from(pushSubscriptions)
    .where(inArray(pushSubscriptions.userId, people));
  await Promise.all(
    devices.flatMap((device) =>
      rows
        .filter((r) => r.userId === device.userId)
        .map(async ({ text, kind }) => {
          try {
            await sendNotification(
              { endpoint: device.endpoint, keys: { p256dh: device.p256dh, auth: device.auth } },
              JSON.stringify({ title: league, body: text, url: `/league/${leagueId}`, tag: kind }),
              {
                TTL: kind === 'draft' ? 120 : 86_400,
                timeout: 5_000,
                vapidDetails: {
                  subject: e.VAPID_SUBJECT!,
                  publicKey: e.VAPID_PUBLIC_KEY!,
                  privateKey: e.VAPID_PRIVATE_KEY!,
                },
              },
            );
          } catch (error) {
            const status = (error as { statusCode?: number }).statusCode;
            // The browser has forgotten this subscription, so we do too.
            if (status === 404 || status === 410) await unsubscribe(device.userId, device.endpoint);
            else console.warn('A push notification was not delivered', status);
          }
        }),
    ),
  );
}

export async function listNotifications(userId: string) {
  return (await db())
    .select({
      id: notifications.id,
      leagueId: notifications.leagueId,
      kind: notifications.kind,
      text: notifications.text,
      read: notifications.read,
      createdAt: notifications.createdAt,
    })
    .from(notifications)
    .where(eq(notifications.userId, userId))
    .orderBy(desc(notifications.id))
    .limit(50);
}

export async function unreadCount(userId: string): Promise<number> {
  return (await db()).$count(
    notifications,
    and(eq(notifications.userId, userId), eq(notifications.read, false)),
  );
}

export async function markRead(userId: string): Promise<void> {
  await (
    await db()
  )
    .update(notifications)
    .set({ read: true })
    .where(and(eq(notifications.userId, userId), eq(notifications.read, false)));
}
