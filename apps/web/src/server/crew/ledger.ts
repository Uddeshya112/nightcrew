import { addDays, compareWindows, DropNotes, explainDropsPrompt, findDrops, isoDay, normaliseRates, type Drop } from '@nightcrew/core';
import { db, json } from '../db.ts';
import { LimitReached, messageOf, UserError } from '../errors.ts';
import { watch } from '../gemini.ts';
import type { Step } from '../think.ts';
import type { ChannelStats, Reason, VideoStats } from '../types.ts';
import * as yt from '../youtube.ts';
import { loadChannel } from './context.ts';

/** Reads the connected channel: totals, daily numbers, and the retention curve of recent videos. */
export async function syncChannel(channelId: string, step: Step): Promise<void> {
  await step('Reading your channel');
  const me = await yt.channelById(channelId, channelId);
  if (!me) throw new UserError('YouTube no longer returns this channel. Reconnect it in Settings.');
  const videos = (await yt.uploads(channelId, me.contentDetails.relatedPlaylists.uploads, 50)).filter((v) => !v.live);
  const today = isoDay(new Date());
  const last = addDays(today, -3); // Analytics runs two to three days behind
  const missing: string[] = [];
  /** One unavailable report should not lose the rest. */
  const attempt = async <T>(label: string, run: () => Promise<T>, fallback: T): Promise<T> => {
    try {
      return await run();
    } catch (e) {
      if (e instanceof LimitReached || (e instanceof UserError && e.code === 'offline')) throw e;
      missing.push(`${label}: ${messageOf(e)}`);
      return fallback;
    }
  };

  await step(`Reading analytics for ${videos.length} videos`);
  const ids = videos.map((v) => v.id);
  const totals = ids.length ? await attempt('Watch time', () => yt.videoTotals(channelId, ids, today), new Map()) : new Map();
  const rates = ids.length ? await attempt('Click rate', () => yt.clickRates(channelId, ids, today), []) : [];
  const fixed = normaliseRates(rates.map((r) => r.rate));
  const rateOf = new Map(rates.map((r, i) => [r.id, { ctr: fixed[i] ?? null, impressions: r.impressions }]));
  const days = await attempt('Daily views', () => yt.dailyTotals(channelId, addDays(last, -55), last), []);
  const traffic = await attempt('Traffic sources', () => yt.trafficSources(channelId, addDays(last, -27), last), []);

  const { stats: before } = await loadChannel(channelId);
  const stats: ChannelStats = {
    subs: Number(me.statistics.subscriberCount ?? 0),
    views: Number(me.statistics.viewCount ?? 0),
    videos: Number(me.statistics.videoCount ?? 0),
    days,
    windows: days.length ? compareWindows(days, last) : null,
    traffic,
    missing,
    bestTimes: before.bestTimes,
  };
  await db()`update channels set title = ${me.snippet.title}, thumb = ${me.snippet.thumbnails?.default?.url ?? null}, stats = ${json(stats)}, synced_at = now() where id = ${channelId}`;
  await db()`delete from videos where channel_id = ${channelId} and not (id = any(${ids}))`;

  for (const [i, v] of videos.entries()) {
    const t = totals.get(v.id);
    const s: VideoStats = {
      views: v.views, likes: v.likes, comments: v.comments,
      avgPercent: t?.avgPercent ?? null, avgSeconds: t?.avgSeconds ?? null, subs: t?.subs ?? null,
      ctr: rateOf.get(v.id)?.ctr ?? null, impressions: rateOf.get(v.id)?.impressions ?? null,
    };
    let curve = null;
    if (i < 25 && v.views >= 20) {
      if (i % 5 === 0) await step(`Reading where viewers leave (${i + 1} of ${Math.min(25, videos.length)})`);
      const c = await attempt('Retention', () => yt.retention(channelId, v.id, today), []);
      if (c.length) curve = c;
    }
    const drops = curve ? findDrops(curve, v.duration) : [];
    await db()`insert into videos (id, channel_id, title, published_at, duration, privacy, stats, retention, drops)
      values (${v.id}, ${channelId}, ${v.title}, ${v.publishedAt}, ${v.duration}, ${v.privacy}, ${json(s)}, ${curve ? json(curve) : null}, ${json(drops)})
      on conflict (id) do update set title = excluded.title, duration = excluded.duration, privacy = excluded.privacy, stats = excluded.stats,
        retention = coalesce(excluded.retention, videos.retention),
        drops = case when excluded.retention is null then videos.drops else excluded.drops end`;
  }
}

/** Gemini watches the moments where viewers left and says what was on screen. */
export async function explainDrops(channelId: string, videoId: string, step: Step): Promise<void> {
  const [v] = await db()<{ title: string; privacy: string; drops: Drop[] }[]>`select title, privacy, drops from videos where id = ${videoId} and channel_id = ${channelId}`;
  if (!v?.drops.length) throw new UserError('This video has no sharp drop to explain.');
  if (v.privacy !== 'public') throw new UserError('Gemini can only watch public videos.');
  await step(`Watching “${v.title}”`);
  const { profile } = await loadChannel(channelId);
  const notes = await watch(videoId, explainDropsPrompt(profile.language, v.drops), DropNotes);
  const reasons: Reason[] = [];
  for (const n of notes.drops) {
    const near = v.drops.reduce((a, b) => (Math.abs(b.from - n.at) < Math.abs(a.from - n.at) ? b : a)).from;
    if (Math.abs(near - n.at) <= 15 && !reasons.some((r) => r.at === near)) reasons.push({ at: near, scene: n.scene, why: n.why, fix: n.fix });
  }
  await db()`update videos set reasons = ${json(reasons)} where id = ${videoId}`;
}

export async function explainNewest(channelId: string, step: Step): Promise<void> {
  const [v] = await db()<{ id: string }[]>`select id from videos where channel_id = ${channelId} and privacy = 'public' and reasons is null and jsonb_array_length(drops) > 0 order by published_at desc limit 1`;
  if (v) await explainDrops(channelId, v.id, step);
}
