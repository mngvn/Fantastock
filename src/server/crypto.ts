import 'server-only';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { env } from './env';

/** Signs guest cookies in local mode. In the cloud, Supabase issues the sessions. */
let cached: Buffer | undefined;

function key(): Buffer {
  if (cached) return cached;
  const { LOCAL_DATA_DIR } = env();
  if (LOCAL_DATA_DIR === 'memory') return (cached = randomBytes(32));
  const file = path.join(LOCAL_DATA_DIR, 'cookie.key');
  if (!existsSync(file)) {
    mkdirSync(LOCAL_DATA_DIR, { recursive: true });
    writeFileSync(file, randomBytes(32).toString('base64'), { mode: 0o600 });
  }
  return (cached = Buffer.from(readFileSync(file, 'utf8'), 'base64'));
}

const mac = (value: string): Buffer => createHmac('sha256', key()).update(value).digest();

export const sign = (value: string): string => `${value}.${mac(value).toString('base64url')}`;

export function unsign(signed: string): string | null {
  const dot = signed.lastIndexOf('.');
  if (dot < 0) return null;
  const value = signed.slice(0, dot);
  const given = Buffer.from(signed.slice(dot + 1), 'base64url');
  const expected = mac(value);
  return given.length === expected.length && timingSafeEqual(given, expected) ? value : null;
}
