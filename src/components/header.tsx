import Link from 'next/link';
import type { User } from '@/server/auth';
import { env } from '@/server/env';
import { unreadCount } from '@/server/notify';

export function Wordmark() {
  return (
    <Link href="/" className="flex items-center gap-2.5" aria-label="Fantastock home">
      <svg width="30" height="26" viewBox="0 0 30 26" aria-hidden>
        <path d="M6 26 18 3h12L18 26z" fill="#ffd60a" />
        <path d="M0 17 7 3h7.5L7.5 17z" fill="#fff" />
      </svg>
      <span className="font-display text-3xl leading-none font-black">Fantastock</span>
    </Link>
  );
}

export async function Header({ user }: { user: User | null }) {
  const unread = user ? await unreadCount(user.id) : 0;
  const link = 'px-2.5 py-3 font-bold hover:text-flash sm:px-3.5';
  return (
    <header className="on-colour bg-deep text-white">
      <div className="page flex flex-wrap items-center justify-between gap-x-4">
        <div className="py-2.5">
          <Wordmark />
        </div>
        {user && (
          <nav aria-label="Main" className="-mx-2.5 flex sm:mx-0">
            <Link href="/practice" className={link}>
              Practice
            </Link>
            <Link href="/learn" className={link}>
              Learn
            </Link>
            <Link href="/inbox" className={link}>
              Inbox
              {unread > 0 && (
                <span className="num ml-1.5 bg-flash px-1.5 text-ink">
                  {unread}
                  <span className="sr-only"> unread</span>
                </span>
              )}
            </Link>
            <Link href="/account" className={link}>
              Account
            </Link>
          </nav>
        )}
        {!user && env().mode === 'cloud' && (
          <Link href="/account" className={link}>
            Sign in
          </Link>
        )}
      </div>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="mt-16 bg-wash">
      <p className="page max-w-6xl py-6 text-dim">
        Fantastock is a game played with pretend money, for entertainment only. Nothing here is
        investment advice, and it is not connected to any broker.
      </p>
    </footer>
  );
}
