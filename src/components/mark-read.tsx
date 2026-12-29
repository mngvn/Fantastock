'use client';

import { useEffect } from 'react';
import { api } from '@/lib/api';

/** Opening the inbox counts as reading it. */
export function MarkRead() {
  useEffect(() => {
    void api('notifications', 'POST').catch(() => undefined);
  }, []);
  return null;
}
