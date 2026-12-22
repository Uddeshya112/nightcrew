import { seal, unseal } from './crypto.ts';
import { db, json } from './db.ts';

export type SecretKey = 'google_client_id' | 'google_client_secret' | 'google_api_key' | 'gemini_key';
export const SECRET_KEYS: SecretKey[] = ['google_client_id', 'google_client_secret', 'google_api_key', 'gemini_key'];

export interface Preferences {
  current?: string;
  brain: 'auto' | 'gemini';
  dailyOn: boolean;
  dailyHour: number;
  timeZone: string;
}
const DEFAULTS: Preferences = { brain: 'auto', dailyOn: true, dailyHour: 7, timeZone: 'Asia/Kolkata' };

export async function preferences(): Promise<Preferences> {
  const [row] = await db()<{ value: Partial<Preferences> }[]>`select value from settings where key = 'preferences'`;
  return { ...DEFAULTS, ...row?.value };
}
export async function savePreferences(change: Partial<Preferences>): Promise<void> {
  await db()`insert into settings (key, value) values ('preferences', ${json(change)})
    on conflict (key) do update set value = settings.value || excluded.value, updated_at = now()`;
}

export async function secret(key: SecretKey): Promise<string | null> {
  const [row] = await db()<{ secret: string | null }[]>`select secret from settings where key = ${key}`;
  return row?.secret ? unseal(row.secret) : null;
}
export async function saveSecret(key: SecretKey, value: string): Promise<void> {
  await db()`insert into settings (key, secret) values (${key}, ${seal(value)})
    on conflict (key) do update set secret = excluded.secret, updated_at = now()`;
}
/** Which keys are saved. The values themselves never leave the server. */
export async function savedSecrets(): Promise<Record<SecretKey, boolean>> {
  const rows = await db()<{ key: string }[]>`select key from settings where secret is not null`;
  const have = new Set(rows.map((r) => r.key));
  return Object.fromEntries(SECRET_KEYS.map((k) => [k, have.has(k)])) as Record<SecretKey, boolean>;
}
