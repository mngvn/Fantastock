import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Profile, SignIn, SignOut } from '@/components/account';
import { Footer, Header } from '@/components/header';
import { PushToggle } from '@/components/push-toggle';
import { getUser } from '@/server/auth';
import { env } from '@/server/env';
import { pushKey } from '@/server/notify';

export const metadata: Metadata = { title: 'Your account' };

export default async function AccountPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const user = await getUser();
  const cloud = env().mode === 'cloud';
  if (!user && !cloud) redirect('/');
  const linkFailed = (await searchParams).error === 'link';
  return (
    <>
      <Header user={user} />
      <main className="page pt-9">
        <div className="max-w-3xl space-y-10">
          <h1 className="text-6xl">{user ? 'Your account' : 'Welcome back'}</h1>
          {user && <Profile name={user.name} />}
          {user && <PushToggle publicKey={pushKey()} />}
          {cloud && (!user || user.guest) && (
            <SignIn guest={Boolean(user)} linkFailed={linkFailed} />
          )}
          {user && <SignOut guest={user.guest} />}
        </div>
      </main>
      <Footer />
    </>
  );
}
