import type { CrewId } from '@nightcrew/core';
import { db, json } from './db.ts';
import { env } from './env.ts';
import { LimitReached, messageOf, UserError } from './errors.ts';

export interface Job {
  id: number;
  kind: string;
  crew: CrewId;
  channelId: string;
  payload: Record<string, unknown>;
  attempts: number;
}
/** How a job reports what it is doing. Every line ends up in the run's log on the desk. */
export interface Step {
  (text: string): Promise<void>;
  /** Something was left out, and why. The run goes on. */
  skip: (text: string) => Promise<void>;
  /** Hands the job to another member of the crew. */
  as: (crew: CrewId) => Promise<void>;
  /** A sign of life during long work. */
  beat: () => Promise<void>;
}
export type Handler = (job: Job, step: Step) => Promise<void>;
/** For work done while somebody waits for the answer, where there is no run to write to. */
export const silent: Step = Object.assign(async () => {}, {
  skip: async () => {},
  as: async () => {},
  beat: async () => {},
});

const LEASE = '3 minutes';
const MAX_ATTEMPTS = 3;
const TRY_AGAIN_MINUTES = 10;

/** Adds a job unless the same one is already waiting or running. */
export async function enqueue(
  kind: string,
  crew: CrewId,
  channelId: string,
  payload: Record<string, unknown> = {},
): Promise<void> {
  await db()`insert into jobs (kind, crew, channel_id, payload, dedupe) values (${kind}, ${crew}, ${channelId}, ${json(payload)}, ${`${kind}:${channelId}:${JSON.stringify(payload)}`})
    on conflict (dedupe) where status in ('waiting', 'running') do nothing`;
}

async function claim(): Promise<Job | null> {
  const [j] = await db()<Job[]>`
    update jobs set status = 'running', attempts = attempts + 1, lease_until = now() + ${LEASE}::interval, started_at = coalesce(started_at, now()), run_after = null, step = 'Starting', error = null
    where id = (
      select id from jobs
      where (status = 'waiting' and (run_after is null or run_after <= now())) or (status = 'running' and lease_until < now())
      order by id for update skip locked limit 1)
    returning id, kind, crew, channel_id as "channelId", payload, attempts`;
  return j ?? null;
}

function stepsOf(job: Job): Step {
  const write = async (text: string, level: 'step' | 'skip') => {
    const line = text.slice(0, 300);
    await db()`update jobs set step = ${line}, lease_until = now() + ${LEASE}::interval,
      log = log || jsonb_build_array(jsonb_build_object('at', now(), 'crew', crew, 'text', ${line}::text, 'level', ${level}::text)) where id = ${job.id}`;
  };
  return Object.assign((text: string) => write(text, 'step'), {
    skip: (text: string) => write(text, 'skip'),
    as: async (crew: CrewId) => void (await db()`update jobs set crew = ${crew} where id = ${job.id}`),
    beat: async () => void (await db()`update jobs set lease_until = now() + ${LEASE}::interval where id = ${job.id}`),
  });
}

/** When a failed job should be tried again by itself, or null when it is over. */
function comeBackAt(job: Job, e: unknown): Date | null {
  if (e instanceof LimitReached) return e.until ?? null;
  // Only connection trouble is worth another go. Everything else needs the owner or a fix.
  if (e instanceof UserError && e.code === 'offline' && job.attempts < MAX_ATTEMPTS)
    return new Date(Date.now() + TRY_AGAIN_MINUTES * 60_000);
  return null;
}

export async function runNext(
  handlers: Record<string, Handler>,
  onGiveUp: (job: Job, message: string, comesBack: Date | null) => Promise<void>,
): Promise<boolean> {
  const job = await claim();
  if (!job) return false;
  const step = stepsOf(job);
  // Long model calls send no steps, so keep the lease alive on a timer too.
  const timer = setInterval(() => void step.beat().catch(() => {}), 45_000);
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
    const again = comeBackAt(job, e);
    // Waiting for an allowance is not a failed try, so it does not count towards giving up.
    await db()`update jobs set status = ${again ? 'waiting' : 'failed'}, error = ${message}, lease_until = null, run_after = ${again},
      attempts = attempts - ${e instanceof LimitReached ? 1 : 0}, finished_at = ${again ? null : new Date()},
      log = log || jsonb_build_array(jsonb_build_object('at', now(), 'crew', crew, 'text', ${message}::text, 'level', ${again ? 'wait' : 'fail'}::text)) where id = ${job.id}`;
    await onGiveUp(job, message, again);
  } finally {
    clearInterval(timer);
    clearInterval(awake);
  }
  return true;
}
