'use client';

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="page pt-16">
      <h1 className="text-6xl">Time out</h1>
      <p className="mt-4 mb-6 text-lg">Something went wrong loading this page. Nothing was lost.</p>
      <button className="btn btn-primary" onClick={reset}>
        Try again
      </button>
    </main>
  );
}
