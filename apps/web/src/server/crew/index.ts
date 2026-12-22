import { z } from 'zod';
import { db } from '../db.ts';
import { messageOf, UserError } from '../errors.ts';
import { reviewMemory } from '../memory.ts';
import { APPROVALS_NEEDED } from '../profile.ts';
import { enqueue, type Handler, type Job } from '../queue.ts';
import { preferences, savedSecrets } from '../settings.ts';
import { brains } from '../think.ts';
import { loadChannel } from './context.ts';
import { draftReplies, readComments } from './echo.ts';
import { explainDrops, explainNewest, learnOldStories, syncChannel } from './ledger.ts';
import { holdItem, returnItem, writeMeasuredReport, writePack, writeReport } from './penn.ts';
import { searchNiche, studyFinds, suggestChannels } from './scout.ts';
import { cutShorts } from './splice.ts';

const ItemJob = z.object({ itemId: z.number(), note: z.string().default('') });
const ClipJob = z.object({ file: z.string(), count: z.number(), frame: z.enum(['blur', 'crop']) });

/** Ideas approved in a row, newest first. Turning one down starts the count again. */
export async function approvalsInARow(channelId: string): Promise<number> {
  const rows = await db()<
    { status: string }[]
  >`select status from items where channel_id = ${channelId} and (approved or status = 'rejected') order by updated_at desc limit ${APPROVALS_NEEDED}`;
  const stop = rows.findIndex((r) => r.status === 'rejected');
  return stop === -1 ? rows.length : stop;
}

/**
 * The night shift, in the order each part needs the one before it. Only reading the channel is essential.
 * Anything else that cannot run is written down and left out, so there is always a report in the morning.
 */
const daily: Handler = async (job, step) => {
  const id = job.channelId;
  await step.as('ledger');
  await syncChannel(id, step);
  const channel = await loadChannel(id);
  const optional = async (run: () => Promise<unknown>) => {
    try {
      await run();
    } catch (e) {
      if (!(e instanceof UserError)) console.error('shift step', e);
      await step.skip(messageOf(e));
    }
  };

  await step.as('scout');
  await optional(() => searchNiche(id, step));
  await optional(() => studyFinds(id, step));
  await step.as('echo');
  await optional(() => readComments(id, step));
  if ((await savedSecrets()).gemini_key) {
    await step.as('ledger');
    await optional(() => explainNewest(id, step));
    await optional(() => learnOldStories(id, step));
  }

  await step.as('penn');
  let ideas: { id: number; score: number }[] = [];
  try {
    ideas = await writeReport(id, step);
  } catch (e) {
    if (!(e instanceof UserError) && !(e instanceof Error && e.name === 'UnreadableReply')) throw e;
    await step.skip(messageOf(e));
    await step('Writing the report from the numbers alone');
    await writeMeasuredReport(id);
  }
  if ((await brains()).length) {
    await step.as('marshal');
    await optional(() => reviewMemory(channel, step));
  }
  const best = ideas.sort((a, b) => b.score - a.score)[0];
  if (channel.profile.autopilot && best?.score && (await approvalsInARow(id)) >= APPROVALS_NEEDED) {
    await db()`update items set status = 'making' where id = ${best.id}`;
    await enqueue('pack', 'penn', id, { itemId: best.id });
  }
};

export const handlers: Record<string, Handler> = {
  daily,
  sync: async (j, s) => {
    await syncChannel(j.channelId, s);
    // The first look should already say something.
    if (!(await db()`select 1 from reports where channel_id = ${j.channelId} limit 1`).length)
      await writeMeasuredReport(j.channelId);
  },
  research: async (j, s) => {
    await searchNiche(j.channelId, s);
    await studyFinds(j.channelId, s);
  },
  suggest: async (j, s) => {
    await suggestChannels(j.channelId, s);
    await searchNiche(j.channelId, s);
  },
  review: async (j, s) => void (await reviewMemory(await loadChannel(j.channelId), s)),
  explain: (j, s) => explainDrops(j.channelId, z.object({ videoId: z.string() }).parse(j.payload).videoId, s),
  pack: (j, s) => {
    const p = ItemJob.parse(j.payload);
    return writePack(p.itemId, p.note, s);
  },
  clips: (j, s) => {
    const p = ClipJob.parse(j.payload);
    return cutShorts(j.channelId, p.file, p.count, p.frame, s);
  },
  replies: (j, s) => draftReplies(j.channelId, s),
};

export async function giveUp(job: Job, message: string, comesBack: Date | null): Promise<void> {
  if (job.kind !== 'pack') return;
  const { itemId } = ItemJob.parse(job.payload);
  await (comesBack ? holdItem(itemId, message) : returnItem(itemId, message));
}

/** Queues the night shift for every channel whose hour has come, and clears out old rows. */
export async function startShifts(now = new Date()): Promise<number> {
  await db()`delete from previews where at < now() - interval '14 days'`;
  await db()`delete from jobs where finished_at < now() - interval '30 days'`;
  await db()`delete from companion_tasks where created_at < now() - interval '2 days'`;
  await db()`delete from readings where day < current_date - 90`;
  await db()`delete from memory_events where reviewed and at < now() - interval '60 days'`;
  const p = await preferences();
  if (!p.dailyOn) return 0;
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: p.timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(now)
      .map((x) => [x.type, x.value]),
  );
  if (Number(parts.hour) < p.dailyHour) return 0;
  const today = `${parts.year}-${parts.month}-${parts.day}`;
  const due = await db()<
    { id: string }[]
  >`update channels set last_daily = ${today} where last_daily is null or last_daily < ${today} returning id`;
  for (const c of due) await enqueue('daily', 'ledger', c.id);
  return due.length;
}
