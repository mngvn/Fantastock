import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Footer, Header } from '@/components/header';
import { NewLeague } from '@/components/new-league';
import { getUser } from '@/server/auth';
import { liveReady, refreshPrices } from '@/server/market-data';

export const metadata: Metadata = { title: 'New league' };

export default async function NewLeaguePage() {
  const user = await getUser();
  if (!user) redirect('/');
  await refreshPrices();
  return (
    <>
      <Header user={user} />
      <main className="page pt-9">
        <h1 className="mb-7 text-6xl">Start a league</h1>
        <NewLeague liveAvailable={await liveReady()} />
      </main>
      <Footer />
    </>
  );
}
