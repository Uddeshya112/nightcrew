import { ageInDays, bestTimes, type Outlier, outlier, StudyNotes, studyPrompt, type Usual, usualViews, type VideoFacts } from '@nightcrew/core';
import { db, json } from '../db.ts';
import { LimitReached, messageOf, UserError } from '../errors.ts';
import { watch } from '../gemini.ts';
import { preferences, savedSecrets } from '../settings.ts';
import type { Step } from '../think.ts';
import * as yt from '../youtube.ts';
import { loadChannel } from './context.ts';

const LANGUAGE_CODES: Record<string, string> = { Hindi: 'hi', English: 'en', Hinglish: 'hi' };

interface Baseline { usual: Usual; videos: VideoFacts[] }
/** A channel's recent uploads and its usual views, kept for most of a day to save quota. */
async function baseline(as: string, rivalId: string): Promise<Baseline> {
  const [kept] = await db()<{ data: Baseline }[]>`select data from baselines where id = ${rivalId} and at > now() - interval '20 hours'`;
  if (kept) return kept.data;
  const videos = (await yt.uploads(as, `UU${rivalId.slice(2)}`, 40)).filter((v) => !v.live);
  const data: Baseline = { usual: usualViews(videos), videos };
  await db()`insert into baselines (id, data) values (${rivalId}, ${json(data)}) on conflict (id) do update set data = excluded.data, at = now()`;
  return data;
}

/** Videos doing far better than their own channel usually does, from chosen rivals and a niche search. */
export async function searchNiche(channelId: string, step: Step): Promise<void> {
  const { profile, stats } = await loadChannel(channelId);
  const words = profile.keywords.split(',').map((w) => w.trim()).filter(Boolean).slice(0, 4);
  const rivals = await db()<{ id: string; title: string }[]>`select id, title from rivals where channel_id = ${channelId}`;
  if (!words.length && !rivals.length) throw new UserError('Add search words in Settings or channels to watch on the Research page first.');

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
      for (const video of b.videos) if (ageInDays(video.publishedAt) <= 60) seen.set(video.id, { video, usual: b.usual });
    });
  }
  const strangers = new Map<string, VideoFacts>();
  const since = new Date(Date.now() - 30 * 86_400_000);
  for (const w of words) {
    await step(`Searching “${w}”`);
    await tolerate(async () => {
      const ids = await yt.searchVideos(channelId, w, since, profile.region, LANGUAGE_CODES[profile.language] ?? 'en');
      for (const v of await yt.videoDetails(channelId, ids)) if (!seen.has(v.id) && v.channelId !== channelId && !v.live) strangers.set(v.id, v);
    });
  }
  const checked = new Set<string>();
  for (const video of [...strangers.values()].sort((a, b) => b.views - a.views)) {
    if (!checked.has(video.channelId) && checked.size >= 12) continue;
    checked.add(video.channelId);
    await tolerate(async () => void seen.set(video.id, { video, usual: (await baseline(channelId, video.channelId)).usual }));
  }

  const measured = [...seen.values()].flatMap(({ video, usual }) => outlier(video, usual) ?? []);
  const keep: Outlier[] = measured.filter((v) => v.ratio >= 1.5).sort((a, b) => b.ratio - a.ratio).slice(0, 40);
  await db()`delete from finds where channel_id = ${channelId} and at < now() - interval '45 days'`;
  for (const v of keep) {
    await db()`insert into finds (channel_id, id, rival_id, rival, title, views, usual, ratio, published_at, duration)
      values (${channelId}, ${v.id}, ${v.channelId}, ${v.channelTitle}, ${v.title}, ${v.views}, ${v.usual}, ${v.ratio}, ${v.publishedAt}, ${v.duration})
      on conflict (channel_id, id) do update set title = excluded.title, views = excluded.views, usual = excluded.usual, ratio = excluded.ratio, at = now()`;
  }
  const { timeZone } = await preferences();
  await db()`update channels set stats = ${json({ ...stats, bestTimes: bestTimes(measured, timeZone) })} where id = ${channelId}`;
}

/** Gemini watches the strongest unseen finds. Stops quietly once the free allowance is gone. */
export async function studyFinds(channelId: string, step: Step): Promise<void> {
  if (!(await savedSecrets()).gemini_key) return;
  const { profile } = await loadChannel(channelId);
  const rows = await db()<{ id: string; title: string; ratio: number }[]>`
    select id, title, ratio from finds where channel_id = ${channelId} and notes is null and duration between 5 and 1500 order by ratio desc limit ${profile.watch}`;
  for (const f of rows) {
    await step(`Watching “${f.title.slice(0, 80)}”`);
    try {
      const notes = await watch(f.id, studyPrompt(profile.niche, profile.language, f.ratio), StudyNotes);
      await db()`update finds set notes = ${json(notes)} where channel_id = ${channelId} and id = ${f.id}`;
    } catch (e) {
      await step(messageOf(e));
      if (e instanceof LimitReached) return;
    }
  }
}
