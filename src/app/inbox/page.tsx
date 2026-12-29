import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Footer, Header } from '@/components/header';
import { MarkRead } from '@/components/mark-read';
import { When } from '@/components/when';
import { getUser } from '@/server/auth';
import { listNotifications } from '@/server/notify';

export const metadata: Metadata = { title: 'Inbox' };

export default async function InboxPage() {
  const user = await getUser();
  if (!user) redirect('/');
  const items = await listNotifications(user.id);
  return (
    <>
      <Header user={user} />
      <main className="page pt-9">
        <div className="max-w-3xl">
          <h1 className="mb-5 text-6xl">Inbox</h1>
          {items.length === 0 ? (
            <p className="text-lg text-dim">
              Draft turns, trade offers and results will arrive here.
            </p>
          ) : (
            <ul className="rows">
              {items.map((n) => (
                <li key={n.id}>
                  <Link
                    href={`/league/${n.leagueId}`}
                    className="flex items-baseline gap-4 py-3 hover:text-brand"
                  >
                    <span className={`flex-1 ${n.read ? '' : 'font-bold'}`}>
                      {!n.read && <span className="sr-only">New: </span>}
                      {n.text}
                    </span>
                    <span className="shrink-0 text-[0.94rem] text-dim">
                      <When at={n.createdAt.getTime()} />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {items.some((n) => !n.read) && <MarkRead />}
        </div>
      </main>
      <Footer />
    </>
  );
}
