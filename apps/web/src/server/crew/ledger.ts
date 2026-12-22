import {
  addDays,
  ageInDays,
  type CurvePoint,
  compareWindows,
  type DayRow,
  type Drop,
  DropNotes,
  explainDropsPrompt,
  type Forecast,
  findDrops,
  gainedPerDay,
  isoDay,
  MEASURE_AFTER_DAYS,
  normaliseRates,
  outcomeOf,
  type VideoFacts,
} from '@nightcrew/core';
import { z } from 'zod';
import { db, json } from '../db.ts';
import { LimitReached, messageOf, UserError } from '../errors.ts';
import { watch } from '../gemini.ts';
import { happened, rememberStory } from '../memory.ts';
import type { Step } from '../queue.ts';
import type { ChannelStats, Reason, VideoStats } from '../types.ts';
import * as yt from '../youtube.ts';
import { loadChannel, loadVideos } from './context.ts';

/** One reading of each video a day. Two of them give a pace, with or without access to Analytics. */
export async function takeReadings(videos: Pick<VideoFacts, 'id' | 'views'>[], ownerId: string): Promise<void> {
  if (!videos.length) return;
  const rows = videos.map((v) => ({ video_id: v.id, owner_id: ownerId, day: isoDay(new Date()), views: v.views }));
  await db()`insert into readings ${db()(rows)} on conflict (video_id, day) do update set views = greatest(readings.views, excluded.views)`;
}

/** Reads the connected channel: totals, daily numbers, and the retention curve of recent videos. */
export async function syncChannel(channelId: string, step: Step): Promise<void> {
  await step('Reading your channel');
  const source = await yt.accessOf(channelId);
  const me = await yt.channelById(channelId, channelId);
  if (!me) throw new UserError('YouTube no longer returns this channel. Check it in Settings.');
  const videos = (await yt.uploads(channelId, channelId, 50)).filter((v) => !v.live);
  await takeReadings(
    videos.filter((v) => v.privacy === 'public'),
    channelId,
  );
  const { stats: before } = await loadChannel(channelId);
  const stats: ChannelStats = {
    source,
    subs: me.subs,
    views: me.views,
    videos: me.videos ?? videos.length,
    days: [],
    windows: null,
    traffic: [],
    missing: [],
    bestTimes: before.bestTimes,
  };
  const details = source === 'owner' ? await readPrivate(channelId, videos, stats, step) : new Map<string, Private>();
  if (source !== 'owner') await readPace(channelId, stats);

  await db()`update channels set title = ${me.title}, thumb = coalesce(${me.thumb}, thumb), stats = ${json(stats)}, synced_at = now() where id = ${channelId}`;
  // The public feed only reaches back so far, so an older video missing from it still exists.
  if (source !== 'public')
    await db()`delete from videos where channel_id = ${channelId} and not (id = any(${videos.map((v) => v.id)}))`;
  for (const v of videos) {
    const p = details.get(v.id);
    const s: VideoStats = {
      views: v.views,
      likes: v.likes,
      comments: v.comments,
      avgPercent: p?.avgPercent ?? null,
      avgSeconds: p?.avgSeconds ?? null,
      subs: p?.subs ?? null,
      ctr: p?.ctr ?? null,
      impressions: p?.impressions ?? null,
    };
    const drops = p?.curve ? findDrops(p.curve, v.duration) : [];
    await db()`insert into videos (id, channel_id, title, published_at, duration, short, privacy, stats, retention, drops)
      values (${v.id}, ${channelId}, ${v.title}, ${v.publishedAt}, ${v.duration}, ${v.short ?? null}, ${v.privacy}, ${json(s)}, ${p?.curve ? json(p.curve) : null}, ${json(drops)})
      on conflict (id) do update set title = excluded.title, duration = greatest(excluded.duration, videos.duration), short = coalesce(excluded.short, videos.short), privacy = excluded.privacy, stats = excluded.stats,
        retention = coalesce(excluded.retention, videos.retention),
        drops = case when excluded.retention is null then videos.drops else excluded.drops end`;
  }
  await measureResults(channelId, step);
}

type Private = Partial<Pick<VideoStats, 'avgPercent' | 'avgSeconds' | 'subs' | 'ctr' | 'impressions'>> & {
  curve?: CurvePoint[];
};
/** What only the owner may see. One unavailable report should not lose the rest. */
async function readPrivate(
  channelId: string,
  videos: VideoFacts[],
  stats: ChannelStats,
  step: Step,
): Promise<Map<string, Private>> {
  const today = isoDay(new Date());
  const last = addDays(today, -3); // Analytics runs two to three days behind
  const attempt = async <T>(label: string, run: () => Promise<T>, fallback: T): Promise<T> => {
    try {
      return await run();
    } catch (e) {
      if (e instanceof LimitReached || (e instanceof UserError && e.code === 'offline')) throw e;
      stats.missing.push(`${label}: ${messageOf(e)}`);
      return fallback;
    }
  };
  await step(`Reading analytics for ${videos.length} videos`);
  const ids = videos.map((v) => v.id);
  const totals: Awaited<ReturnType<typeof yt.videoTotals>> = ids.length
    ? await attempt('Watch time', () => yt.videoTotals(channelId, ids, today), new Map())
    : new Map();
  const rates = ids.length ? await attempt('Click rate', () => yt.clickRates(channelId, ids, today), []) : [];
  const fixed = normaliseRates(rates.map((r) => r.rate));
  stats.days = await attempt('Daily views', () => yt.dailyTotals(channelId, addDays(last, -55), last), [] as DayRow[]);
  stats.windows = stats.days.length ? compareWindows(stats.days, last) : null;
  stats.traffic = await attempt('Traffic sources', () => yt.trafficSources(channelId, addDays(last, -27), last), []);

  const out = new Map<string, Private>();
  for (const [i, v] of videos.entries()) {
    const t = totals.get(v.id);
    const r = rates.findIndex((x) => x.id === v.id);
    const p: Private = {
      avgPercent: t?.avgPercent,
      avgSeconds: t?.avgSeconds,
      subs: t?.subs,
      ctr: r < 0 ? null : fixed[r],
      impressions: rates[r]?.impressions,
    };
    if (i < 25 && v.views >= 20) {
      if (i % 5 === 0) await step(`Reading where viewers leave (${i + 1} of ${Math.min(25, videos.length)})`);
      const c = await attempt('Retention', () => yt.retention(channelId, v.id, today), []);
      if (c.length) p.curve = c;
    }
    out.set(v.id, p);
  }
  return out;
}
/** Without Analytics the daily views come from our own readings, so they start on the day the channel was added. */
async function readPace(channelId: string, stats: ChannelStats): Promise<void> {
  const rows = await db()<
    { id: string; day: string; views: number }[]
  >`select video_id as id, day::text, views from readings where owner_id = ${channelId} and day > current_date - 60`;
  stats.days = gainedPerDay(rows).map((d) => ({ ...d, minutes: 0, subsGained: 0, subsLost: 0 }));
  const last = stats.days.at(-1)?.day;
  if (last && stats.days.length > 28) stats.windows = compareWindows(stats.days, last);
}

/** Checks each published video's forecast against what happened, and lets the memory hear about it. */
async function measureResults(channelId: string, step: Step): Promise<void> {
  const open = await db()<
    { id: number; title: string; video_id: string; forecast: Forecast | null; hook: string | null }[]
  >`
    select id, title, video_id, forecast, coalesce(pack->'scenes'->0->>'voice', idea->>'hook') as hook from items where channel_id = ${channelId} and status = 'done' and video_id is not null and outcome is null`;
  if (!open.length) return;
  const { rows, usual } = await loadVideos(channelId);
  for (const i of open) {
    const v = rows.find((r) => r.id === i.video_id);
    if (!v) continue;
    const result = outcomeOf(
      v.stats.views,
      v.short ? (usual.short ?? usual.any) : (usual.long ?? usual.any),
      ageInDays(v.at.toISOString()),
      i.forecast,
    );
    if (!result) continue;
    await db()`update items set outcome = ${json(result)} where id = ${i.id}`;
    const verdict =
      result.inside == null
        ? ''
        : result.inside
          ? ', as forecast'
          : `, forecast was ${i.forecast!.low}x to ${i.forecast!.high}x`;
    await step(`“${i.title}” is at ${result.ratio}x your usual after ${result.days} days${verdict}`);
    const watched = v.stats.avgPercent == null ? '' : ` Watched ${Math.round(v.stats.avgPercent)}% on average.`;
    await happened(
      channelId,
      `“${v.title}” got ${result.ratio}x the channel's usual views after ${MEASURE_AFTER_DAYS}+ days${verdict}.${watched} It opened with: ${i.hook ?? 'unknown'}`,
      { type: 'video', id: v.id, note: v.title },
    );
  }
}

/** Gemini watches the moments where viewers left and says what was on screen. */
export async function explainDrops(channelId: string, videoId: string, step: Step): Promise<void> {
  const [v] = await db()<
    { title: string; privacy: string; drops: Drop[] }[]
  >`select title, privacy, drops from videos where id = ${videoId} and channel_id = ${channelId}`;
  if (!v?.drops.length) throw new UserError('This video has no sharp drop to explain.');
  if (v.privacy !== 'public') throw new UserError('Gemini can only watch public videos.');
  await step(`Watching “${v.title}”`);
  const { profile } = await loadChannel(channelId);
  const notes = await watch(videoId, explainDropsPrompt(profile.language, v.drops), DropNotes);
  const reasons: Reason[] = [];
  for (const n of notes.drops) {
    const near = v.drops.reduce((a, b) => (Math.abs(b.from - n.at) < Math.abs(a.from - n.at) ? b : a)).from;
    if (Math.abs(near - n.at) <= 15 && !reasons.some((r) => r.at === near))
      reasons.push({ at: near, scene: n.scene, why: n.why, fix: n.fix });
  }
  await db()`update videos set reasons = ${json(reasons)} where id = ${videoId}`;
  for (const r of reasons)
    await happened(channelId, `Viewers left “${v.title}” during: ${r.scene}. Likely why: ${r.why}`, {
      type: 'video',
      id: videoId,
      note: v.title,
    });
}

export async function explainNewest(channelId: string, step: Step): Promise<void> {
  const [v] = await db()<
    { id: string }[]
  >`select id from videos where channel_id = ${channelId} and privacy = 'public' and reasons is null and jsonb_array_length(drops) > 0 order by published_at desc limit 1`;
  if (v) await explainDrops(channelId, v.id, step);
}

const OwnStory = z.object({ story: z.string().min(10).max(900) });
const STORIES_A_NIGHT = 2;
/** Watches the channel's older videos, a couple a night, so the memory knows which stories were already told. */
export async function learnOldStories(channelId: string, step: Step): Promise<void> {
  const rows = await db()<{ id: string; title: string }[]>`
    select v.id, v.title from videos v where v.channel_id = ${channelId} and v.privacy = 'public' and coalesce(v.short, false) = false and v.duration <= 1500
      and not exists (select 1 from memories m where m.channel_id = ${channelId} and m.kind = 'story' and m.evidence @> jsonb_build_array(jsonb_build_object('type', 'video', 'id', v.id)))
      and not exists (select 1 from items i where i.channel_id = ${channelId} and i.video_id = v.id)
    order by (v.stats->>'views')::int desc limit ${STORIES_A_NIGHT}`;
  for (const v of rows) {
    await step(`Watching your own “${v.title.slice(0, 80)}” to remember its story`);
    const { story } = await watch(
      v.id,
      'This is the creator\'s own video. JSON: {"story":"one plain sentence in English: who, where, what threatens them, how it opens and what the twist or ending is"}',
      OwnStory,
    );
    await rememberStory(channelId, { type: 'video', id: v.id, title: v.title }, story);
  }
}
