import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { EnterForm } from '@/components/enter-form';
import { Header } from '@/components/header';
import { JoinNow } from '@/components/join-now';
import { getUser } from '@/server/auth';
import { leagueByCode } from '@/server/leagues';

export const metadata: Metadata = { title: 'You are invited' };

export default async function JoinPage({ params }: { params: Promise<{ code: string }> }) {
  const code = decodeURIComponent((await params).code);
  if (!/^[a-z0-9]{1,12}$/i.test(code)) redirect('/');
  const [user, league] = await Promise.all([getUser(), leagueByCode(code)]);
  return (
    <div className="on-colour flex min-h-dvh flex-col bg-brand text-white">
      <Header user={user} />
      <main className="page flex flex-1 flex-col justify-center py-12">
        {league ? (
          <>
            <p className="text-xl">You are invited to</p>
            <h1 className="mt-1 text-7xl sm:text-9xl">{league.name}</h1>
            <p className="mt-4 mb-8 max-w-[44ch] text-xl">
              A fantasy league for the stock market, with {league.teams}{' '}
              {league.teams === 1 ? 'team' : 'teams'} so far. Draft stocks, set your lineup, beat
              your friends. Pretend money only.
            </p>
            {user ? <JoinNow code={code} /> : <EnterForm action="Continue" />}
          </>
        ) : (
          <>
            <h1 className="text-6xl">That invite does not work</h1>
            <p className="mt-4 mb-6 text-xl">
              Check the code with whoever sent it. The league may have been deleted.
            </p>
            <Link href="/" className="btn btn-flash self-start">
              Go to the home page
            </Link>
          </>
        )}
      </main>
    </div>
  );
}
