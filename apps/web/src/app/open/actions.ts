'use server';
import { headers } from 'next/headers';
import { letIn, mayTry } from '@/server/owner.ts';

export async function open(key: string): Promise<{ ok: boolean; message?: string }> {
  const address = (await headers()).get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'local';
  if (!mayTry(`open:${address}`)) return { ok: false, message: 'Too many tries. Wait a minute.' };
  return (await letIn(String(key).trim().slice(0, 200)))
    ? { ok: true }
    : { ok: false, message: 'That key is not right.' };
}
