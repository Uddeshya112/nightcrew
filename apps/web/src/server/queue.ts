import type { CrewId } from '@nightcrew/core';
import { db, json } from './db.ts';
import { env } from './env.ts';
import { LimitReached, messageOf, UserError } from './errors.ts';
import type { Step } from './think.ts';

export interface Job { id: number; kind: string; crew: CrewId; channelId: string; payload: Record<string, unknown>; attempts: number }
export type Handler = (job: Job, step: Step & { as: (crew: CrewId) => Promise<void> }) => Promise<void>;

const LEASE = '3 minutes';
const MAX_ATTEMPTS = 3;

/** Adds a job unless the same one is already waiting or running. */
export async function enqueue(kind: string, crew: CrewId, channelId: string, payload: Record<string, unknown> = {}): Promise<void> {
  await db()`insert into jobs (kind, crew, channel_id, payload, dedupe) values (${kind}, ${crew}, ${channelId}, ${json(payload)}, ${`${kind}:${channelId}:${JSON.stringify(payload)}`})
    on conflict (dedupe) where status in ('waiting', 'running') do nothing`;
}

async function claim(): Promise<Job | null> {
  const [j] = await db()<Job[]>`
    update jobs set status = 'running', attempts = attempts + 1, lease_until = now() + ${LEASE}::interval, step = 'Starting', error = null
    where id = (
      select id from jobs where status = 'waiting' or (status = 'running' and lease_until < now())
      order by id for update skip locked limit 1)
    returning id, kind, crew, channel_id as "channelId", payload, attempts`;
  return j ?? null;
}

export async function runNext(handlers: Record<string, Handler>, onGiveUp: (job: Job, message: string) => Promise<void>): Promise<boolean> {
  const job = await claim();
  if (!job) return false;
  const beat = async () => void (await db()`update jobs set lease_until = now() + ${LEASE}::interval where id = ${job.id}`);
  const step = Object.assign(
    async (text: string) => void (await db()`update jobs set step = ${text.slice(0, 300)}, lease_until = now() + ${LEASE}::interval where id = ${job.id}`),
    { beat, as: async (crew: CrewId) => void (await db()`update jobs set crew = ${crew} where id = ${job.id}`) },
  );
  // Long model calls send no steps, so keep the lease alive on a timer too.
  const timer = setInterval(() => void beat().catch(() => {}), 45_000);
  // Free hosting sleeps without visitors. A request to ourselves counts as one until the job is done.
  const awake = setInterval(() => void fetch(`${env().PUBLIC_URL}/api/health`).catch(() => {}), 5 * 60_000);
  try {
    if (job.attempts > MAX_ATTEMPTS) throw new UserError('This kept stopping halfway. Try it again later.');
    const handler = handlers[job.kind];
    if (!handler) throw new UserError(`Unknown job “${job.kind}”.`);
    await handler(job, step);
    await db()`update jobs set status = 'done', finished_at = now(), lease_until = null where id = ${job.id}`;
  } catch (e) {
    const message = messageOf(e);
    if (!(e instanceof UserError)) console.error(`job ${job.id} ${job.kind}`, e);
    // Only connection trouble is worth another go by itself.
    const retry = e instanceof UserError && !(e instanceof LimitReached) && e.code === 'offline' && job.attempts < MAX_ATTEMPTS;
    await db()`update jobs set status = ${retry ? 'waiting' : 'failed'}, error = ${message}, lease_until = null, finished_at = ${retry ? null : new Date()} where id = ${job.id}`;
    if (!retry) await onGiveUp(job, message);
  } finally {
    clearInterval(timer);
    clearInterval(awake);
  }
  return true;
}
