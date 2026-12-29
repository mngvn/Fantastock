'use client';

import { useEffect, useState } from 'react';

const text = (at: number): string =>
  new Date(at).toLocaleString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });

/** A moment in the reader's own time zone, which only their browser knows. */
export function When({ at }: { at: number }) {
  return <time suppressHydrationWarning>{text(at)}</time>;
}

/** The current time, updated every `every` milliseconds. Null until the page is running. */
export function useNow(every: number): number | null {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const update = () => setNow(Date.now());
    const first = setTimeout(update, 0);
    const timer = setInterval(update, every);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [every]);
  return now;
}
