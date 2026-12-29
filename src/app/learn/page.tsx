import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Footer, Header } from '@/components/header';
import { Learn } from '@/components/learn';
import { getUser } from '@/server/auth';
import { updateBadges } from '@/server/practice';

export const metadata: Metadata = { title: 'Learn' };

export default async function LearnPage() {
  const user = await getUser();
  if (!user) redirect('/');
  return (
    <>
      <Header user={user} />
      <main className="page pt-9">
        <h1 className="mb-9 text-6xl">Know the game</h1>
        <Learn initial={await updateBadges(user.id)} />
      </main>
      <Footer />
    </>
  );
}
