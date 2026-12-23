import { type CompanionInfo, TASKS, type TaskKind, type TaskPayload, type TaskResult } from '@nightcrew/core';
import { sha256, token } from './crypto.ts';
import { db, json } from './db.ts';
import { UserError } from './errors.ts';

const ONLINE = '60 seconds';
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // nothing that looks like something else

export async function newPairingCode(): Promise<string> {
  const bytes = crypto.getRandomValues(new Uint8Array(10));
  const raw = [...bytes].map((b) => ALPHABET[b % ALPHABET.length]).join('');
  const code = `${raw.slice(0, 5)}-${raw.slice(5)}`;
  await db()`delete from pairing_codes`;
  await db()`insert into pairing_codes values (${sha256(code)}, now() + interval '15 minutes')`;
  return code;
}

/** Trades a one-time code for a long-lived token. Only the token's hash is kept. */
export async function pair(code: string, name: string): Promise<string | null> {
  const used =
    await db()`delete from pairing_codes where code_hash = ${sha256(code.trim().toUpperCase())} and expires_at > now() returning 1`;
  if (!used.length) return null;
  const t = token();
  await db()`insert into companions (name, token_hash, last_seen) values (${name}, ${sha256(t)}, now())`;
  return t;
}

export async function companionFrom(request: Request): Promise<number | null> {
  const t = /^Bearer (.+)$/.exec(request.headers.get('authorization') ?? '')?.[1];
  if (!t) return null;
  const [row] = await db()<{ id: number }[]>`select id from companions where token_hash = ${sha256(t)}`;
  return row?.id ?? null;
}

export async function checkIn(id: number, info?: CompanionInfo): Promise<void> {
  await db()`update companions set last_seen = now(), info = coalesce(${info ? json(info) : null}, info) where id = ${id}`;
}

export interface Companion {
  id: number;
  name: string;
  online: boolean;
  lastSeen: Date | null;
  info: CompanionInfo | null;
}
export async function companions(): Promise<Companion[]> {
  return db()<
    Companion[]
  >`select id, name, info, last_seen as "lastSeen", coalesce(last_seen > now() - ${ONLINE}::interval, false) as online from companions order by online desc, last_seen desc`;
}
export async function onlineWith(need: 'claude' | 'ffmpeg' | 'local'): Promise<boolean> {
  return (await companions()).some((c) => c.online && c.info?.[need]);
}

export async function nextTask(companionId: number) {
  const [t] = await db()<{ id: number; kind: TaskKind; payload: unknown }[]>`
    update companion_tasks set status = 'running', companion_id = ${companionId}, claimed_at = now()
    where id = (select id from companion_tasks where status = 'waiting' order by id for update skip locked limit 1)
    returning id, kind, payload`;
  return t ?? null;
}
export async function finishTask(
  companionId: number,
  taskId: number,
  ok: boolean,
  result: unknown,
  error?: string,
): Promise<boolean> {
  const [t] = await db()<
    { kind: TaskKind }[]
  >`select kind from companion_tasks where id = ${taskId} and companion_id = ${companionId} and status = 'running'`;
  if (!t) return false;
  const parsed = ok ? TASKS[t.kind].result.safeParse(result) : null;
  const good = parsed?.success ?? false;
  await db()`update companion_tasks set status = ${good ? 'done' : 'failed'}, result = ${good ? json(parsed!.data) : null},
    error = ${good ? null : (error ?? 'The companion sent an unexpected answer. Update it from Settings.')} where id = ${taskId}`;
  return true;
}

/** Hands work to the PC and waits for it. Gives up if the PC goes quiet, so a job never hangs. */
export async function onPc<K extends TaskKind>(
  kind: K,
  payload: TaskPayload<K>,
  minutes: number,
  beat: () => Promise<void>,
): Promise<TaskResult<K>> {
  const [t] = await db()<
    { id: number }[]
  >`insert into companion_tasks (kind, payload) values (${kind}, ${json(payload)}) returning id`;
  const stopAt = Date.now() + minutes * 60_000;
  for (let n = 0; ; n++) {
    await new Promise((r) => setTimeout(r, n < 20 ? 300 : 1500));
    if (n % 10 === 0) await beat();
    const [row] = await db()<{ status: string; result: TaskResult<K>; error: string | null; quiet: boolean }[]>`
      select t.status, t.result, t.error, not exists (select 1 from companions c where c.last_seen > now() - interval '2 minutes') as quiet
      from companion_tasks t where t.id = ${t!.id}`;
    if (row?.status === 'done') return row.result;
    if (row?.status === 'failed') throw new UserError(row.error ?? 'The companion could not finish this.', 'companion');
    if (!row || row.quiet || Date.now() > stopAt) {
      await db()`update companion_tasks set status = 'cancelled' where id = ${t!.id}`;
      throw new UserError(
        row?.quiet
          ? 'Your PC went offline while working on this. Start the companion and try again.'
          : 'Your PC took too long on this. Try again.',
        'companion',
      );
    }
  }
}
