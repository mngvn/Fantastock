import { useCallback, useEffect, useRef, useState } from 'react';
import type { QuoteMap } from '../types';
import { getQuotes } from '../services/marketData';

interface UseQuotesResult {
  quotes: QuoteMap;
  loading: boolean;
  error: string | null;
  /** Last successful refresh time. */
  updatedAt: number | null;
  refresh: () => void;
}

/**
 * Loads quotes for the given symbols and exposes a manual `refresh`. The symbol
 * set is compared by value so callers can pass a fresh array each render.
 */
export function useQuotes(symbols: string[], autoRefreshMs?: number): UseQuotesResult {
  const [quotes, setQuotes] = useState<QuoteMap>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);

  const key = symbols.slice().sort().join(',');
  const symbolsRef = useRef(symbols);
  symbolsRef.current = symbols;

  const refresh = useCallback(async () => {
    const current = symbolsRef.current;
    if (current.length === 0) {
      setQuotes({});
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const next = await getQuotes(current);
      setQuotes(next);
      setUpdatedAt(Date.now());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load market data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useEffect(() => {
    if (!autoRefreshMs) return;
    const id = window.setInterval(refresh, autoRefreshMs);
    return () => window.clearInterval(id);
  }, [autoRefreshMs, refresh]);

  return { quotes, loading, error, updatedAt, refresh };
}
