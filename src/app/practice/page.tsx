import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Footer, Header } from '@/components/header';
import { Practice } from '@/components/practice/practice';
import { getUser } from '@/server/auth';
import { liveReady, refreshPrices } from '@/server/market-data';
import { getPractice } from '@/server/practice';

export const metadata: Metadata = { title: 'Practice' };

export default async function PracticePage({
  searchParams,
}: {
  searchParams: Promise<{ market?: string }>;
}) {
  const user = await getUser();
  if (!user) redirect('/');
  await refreshPrices();
  const live = await liveReady();
  const kind = (await searchParams).market === 'live' && live ? 'live' : 'sandbox';
  const view = await getPractice(user.id, kind);
  return (
    <>
      <Header user={user} />
      <Practice key={kind} initial={view} kind={kind} liveAvailable={live} />
      <Footer />
    </>
  );
}
