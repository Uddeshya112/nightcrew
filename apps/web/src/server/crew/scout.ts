import {
  ageInDays,
  bestTimes,
  median,
  type Outlier,
  outlier,
  pace,
  STUDY_LONG,
  STUDY_SHORTS,
  StudyNotes,
  Suggestions,
  studyGap,
  studyPrompt,
  suggestChannelsPrompt,
  type Usual,
  usualViews,
  type VideoFacts,
} from '@nightcrew/core';
import { db, json } from '../db.ts';
import { env } from '../env.ts';
import { LimitReached, messageOf, UserError } from '../errors.ts';
import { watch } from '../gemini.ts';
import type { Step } from '../queue.ts';
import { preferences, savedSecrets } from '../settings.ts';
import { think } from '../think.ts';
import * as yt from '../youtube.ts';
import { feedOf, findPublic } from '../youtube-public.ts';
import { about, loadChannel, mine } from './context.ts';
import { takeReadings } from './ledger.ts';

const LANGUAGE_CODES: Record<string, string> = { Hindi: 'hi', English: 'en', Hinglish: 'hi' };

interface Baseline {
  usual: Usual;
  videos: VideoFacts[];
}
/** A channel's recent uploads and its usual views, kept for most of a day to save quota. */
async function baseline(as: string, rivalId: string): Promise<Baseline> {
  const [kept] = await db()<
    { data: Baseline }[]
  >`select data from baselines where id = ${rivalId} and at > now() - interval '20 hours'`;
  if (kept) return kept.data;
  const videos = (await yt.uploads(as, rivalId, 40)).filter((v) => !v.live);
  await takeReadings(videos, rivalId);
  const data: Baseline = { usual: usualViews(videos), videos };
  await db()`insert into baselines (id, data) values (${rivalId}, ${json(data)}) on conflict (id) do update set data = excluded.data, at = now()`;
  return data;
}

/** Videos doing at least as well as their own channel usually does, from chosen rivals and a niche search. */
export async function searchNiche(channelId: string, step: Step): Promise<void> {
  const { profile, stats } = await loadChannel(channelId);
  // With no search words of its own, the niche is what to search for.
  const words = (profile.keywords || profile.niche)
    .split(',')
    .map((w) => w.trim())
    .filter(Boolean)
    .slice(0, 4);
  const rivals = await db()<
    { id: string; title: string }[]
  >`select id, title from rivals where channel_id = ${channelId}`;
  const canSearch = (await yt.accessOf(channelId)) !== 'public';
  if (!rivals.length && !(canSearch && words.length))
    throw new UserError('Add channels to watch on the Research page first.', 'nothing-to-watch');

  const seen = new Map<string, { video: VideoFacts; usual: Usual }>();
  const tolerate = async (run: () => Promise<void>) => {
    try {
      await run();
    } catch (e) {
      if (e instanceof LimitReached || !(e instanceof UserError)) throw e; // one odd channel should not stop the search
    }
  };
  for (const r of rivals) {
    await step(`Checking ${r.title}`);
    await tolerate(async () => {
      const b = await baseline(channelId, r.id);
      for (const video of b.videos)
        if (ageInDays(video.publishedAt) <= 60) seen.set(video.id, { video, usual: b.usual });
    });
  }
  const strangers = new Map<string, VideoFacts>();
  const since = new Date(Date.now() - 30 * 86_400_000);
  if (!canSearch && words.length)
    await step.skip('Searching all of YouTube needs a Google API key, so only your watched channels were checked');
  for (const w of canSearch ? words : []) {
    await step(`Searching “${w}”`);
    await tolerate(async () => {
      const ids = await yt.searchVideos(channelId, w, since, profile.region, LANGUAGE_CODES[profile.language] ?? 'en');
      for (const v of await yt.videoDetails(channelId, ids))
        if (!seen.has(v.id) && v.channelId !== channelId && !v.live) strangers.set(v.id, v);
    });
  }
  const checked = new Set<string>();
  for (const video of [...strangers.values()].sort((a, b) => b.views - a.views)) {
    if (!checked.has(video.channelId) && checked.size >= 30) continue;
    checked.add(video.channelId);
    await tolerate(
      async () => void seen.set(video.id, { video, usual: (await baseline(channelId, video.channelId)).usual }),
    );
  }

  const chosen = new Set(rivals.map((r) => r.id));
  const measured = [...seen.values()].flatMap(({ video, usual }) => outlier(video, usual) ?? []);
  const keep: Outlier[] = measured
    .filter((v) => v.ratio >= 1 || chosen.has(v.channelId))
    .sort((a, b) => Number(chosen.has(b.channelId)) - Number(chosen.has(a.channelId)) || b.ratio - a.ratio)
    .slice(0, 150);
  await db()`delete from finds where channel_id = ${channelId} and at < now() - interval '45 days'`;
  const climbing = await paces([...new Set(keep.map((v) => v.channelId))]);
  for (const v of keep) {
    await db()`insert into finds (channel_id, id, rival_id, rival, title, views, usual, ratio, published_at, duration, short, pace)
      values (${channelId}, ${v.id}, ${v.channelId}, ${v.channelTitle}, ${v.title}, ${v.views}, ${v.usual}, ${v.ratio}, ${v.publishedAt}, ${v.duration}, ${v.short ?? null}, ${climbing.get(v.id) ?? null})
      on conflict (channel_id, id) do update set title = excluded.title, views = excluded.views, usual = excluded.usual, ratio = excluded.ratio, short = coalesce(excluded.short, finds.short), pace = excluded.pace, at = now()`;
  }
  const beat = keep.filter((v) => v.ratio >= 1.5).length;
  await step(`${beat} ${beat === 1 ? 'video beats' : 'videos beat'} their channel’s usual`);
  const { timeZone } = await preferences();
  await db()`update channels set stats = ${json({ ...stats, bestTimes: bestTimes(measured, timeZone) })} where id = ${channelId}`;
}

/** Views per day of every video we have at least two readings of. */
async function paces(owners: string[]): Promise<Map<string, number>> {
  const rows = await db()<
    { id: string; day: string; views: number }[]
  >`select video_id as id, day::text, views from readings where owner_id = any(${owners}) and day > current_date - 8`;
  return pace(rows);
}

/** Asks for channels worth watching and keeps only those that exist and are still uploading. */
export async function suggestChannels(channelId: string, step: Step): Promise<void> {
  const c = await loadChannel(channelId);
  const have = await db()<
    { id: string; title: string }[]
  >`select id, title from rivals where channel_id = ${channelId}`;
  await step('Thinking of channels your viewers would like');
  const { value } = await think(
    suggestChannelsPrompt(
      (await about(c, 'channels to learn from')).text,
      await mine(channelId, 8),
      have.map((h) => h.title),
    ),
    Suggestions,
    step,
  );
  const known = new Set([channelId, ...have.map((h) => h.id)]);
  let added = 0;
  for (const s of value.channels) {
    if (added === 8) break;
    try {
      const found = await findPublic(s.handle);
      if (known.has(found.id)) continue;
      const { videos } = await feedOf(found.id);
      const newest = videos[0];
      // A name that exists but went quiet, or never had an audience, teaches nothing.
      if (!newest || ageInDays(newest.publishedAt) > 60 || median(videos.map((v) => v.views)) < 200) continue;
      known.add(found.id);
      await db()`insert into rivals (channel_id, id, title) values (${channelId}, ${found.id}, ${found.title}) on conflict do nothing`;
      added++;
      await step(`Added ${found.title}: ${s.why || 'similar audience'}`);
    } catch (e) {
      if (!(e instanceof UserError)) throw e;
      if (e.code === 'offline') throw e;
    }
  }
  if (!added) throw new UserError('None of the suggested channels could be confirmed. Add one yourself and try again.');
}

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Gemini watches the strongest unseen finds, long and short. Stops once the free allowance is gone. */
export async function studyFinds(channelId: string, step: Step): Promise<void> {
  if (!(await savedSecrets()).gemini_key) return;
  const { profile } = await loadChannel(channelId);
  const unseen = (short: boolean, limit: number) => db()<
    { id: string; title: string; ratio: number; duration: number }[]
  >`select id, title, ratio, duration from finds where channel_id = ${channelId} and notes is null
      and coalesce(short, duration between 1 and 180) = ${short} and (duration = 0 or duration between 5 and 1500)
      order by rival_id in (select id from rivals where channel_id = ${channelId}) desc nulls last, ratio desc limit ${limit}`;
  const rows = [...(await unseen(false, STUDY_LONG)), ...(await unseen(true, STUDY_SHORTS))];
  // Only the real service has a limit per minute to stay under.
  const paced = env().GEMINI_API.startsWith('https:');
  let next = 0;
  let failed = 0;
  for (const [i, f] of rows.entries()) {
    if (paced) await pause(Math.max(0, next - Date.now()));
    next = Date.now() + studyGap(f.duration) * 1000;
    await step(`Watching ${i + 1} of ${rows.length}: “${f.title.slice(0, 80)}”`);
    try {
      const notes = await watch(f.id, studyPrompt(profile.niche, profile.language, f.ratio), StudyNotes, 'watch');
      await db()`update finds set notes = ${json(notes)} where channel_id = ${channelId} and id = ${f.id}`;
      failed = 0;
    } catch (e) {
      await step.skip(messageOf(e));
      // One video that cannot be watched is nothing. Several in a row means the service itself is not answering.
      if (e instanceof LimitReached || ++failed === 5) return;
    }
  }
}
