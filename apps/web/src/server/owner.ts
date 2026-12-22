import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { same, sha256, sign } from './crypto.ts';
import { env } from './env.ts';

/**
 * There is one owner and no login form. The owner opens a private link once per device, which
 * leaves a signed cookie. Changing OWNER_KEY signs every device out.
 */
const COOKIE = 'nightcrew_owner';
const YEAR = 365 * 86_400;

export function makePass(now = Date.now()): string {
  const body = `${Math.floor(now / 1000) + YEAR}.${sha256(env().OWNER_KEY).slice(0, 16)}`;
  return `${body}.${sign(body)}`;
}
export function passIsValid(pass: string | undefined, now = Date.now()): boolean {
  const [exp, keyId, mac] = (pass ?? '').split('.');
  if (!exp || !keyId || !mac) return false;
  return (
    same(mac, sign(`${exp}.${keyId}`)) && keyId === sha256(env().OWNER_KEY).slice(0, 16) && Number(exp) > now / 1000
  );
}

export async function isOwner(): Promise<boolean> {
  return passIsValid((await cookies()).get(COOKIE)?.value);
}
export async function requireOwner(): Promise<void> {
  if (!(await isOwner())) redirect('/open');
}

const tries = new Map<string, number[]>();
/** Ten tries a minute per address. */
export function mayTry(address: string, now = Date.now()): boolean {
  if (tries.size > 5000) tries.clear();
  const recent = (tries.get(address) ?? []).filter((t) => now - t < 60_000);
  tries.set(address, [...recent, now]);
  return recent.length < 10;
}

export async function letIn(key: string): Promise<boolean> {
  if (!same(key, env().OWNER_KEY)) return false;
  (await cookies()).set(COOKIE, makePass(), {
    httpOnly: true,
    secure: env().PUBLIC_URL.startsWith('https'),
    sameSite: 'lax',
    maxAge: YEAR,
    path: '/',
  });
  return true;
}
export async function leave(): Promise<void> {
  (await cookies()).delete(COOKIE);
}
