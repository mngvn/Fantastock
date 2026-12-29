import Link from 'next/link';
import { Wordmark } from '@/components/header';

export default function NotFound() {
  return (
    <>
      <header className="on-colour bg-deep text-white">
        <div className="page py-2.5">
          <Wordmark />
        </div>
      </header>
      <main className="page pt-16">
        <h1 className="text-6xl">Off the board</h1>
        <p className="mt-4 mb-6 max-w-prose text-lg">
          This page does not exist, or it belongs to a league you are not in. If a friend invited
          you, use the invite code.
        </p>
        <Link href="/" className="btn btn-primary">
          Go to your leagues
        </Link>
      </main>
    </>
  );
}
