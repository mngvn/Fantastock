import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { Footer, Header } from '@/components/header';
import { LeagueApp } from '@/components/league/league';
import { getUser } from '@/server/auth';
import { AppError } from '@/server/errors';
import { getBoard, getSnapshot } from '@/server/leagues';

export const metadata: Metadata = { title: 'League' };

export default async function LeaguePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getUser();
  if (!user) redirect('/');
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const found = await load(id, user.id);
  if (!found) notFound();
  return (
    <>
      <Header user={user} />
      <LeagueApp {...found} />
      <Footer />
    </>
  );
}

async function load(id: string, userId: string) {
  try {
    const initial = (await getSnapshot(id, userId))!;
    return { initial, prices: await getBoard(id, userId) };
  } catch (error) {
    if (error instanceof AppError && error.status === 404) return null;
    throw error;
  }
}
