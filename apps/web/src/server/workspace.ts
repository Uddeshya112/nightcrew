import { watchingAt } from '@nightcrew/core';
import { companions } from './companion.ts';
import { approvalsInARow } from './crew/index.ts';
import { loadChannel } from './crew/context.ts';
import { db } from './db.ts';
import { env } from './env.ts';
import { preferences, savedSecrets } from './settings.ts';
import type { Find, Item, JobView, Video, Workspace } from './types.ts';
import { redirectUri } from './youtube.ts';

export async function currentChannelId(): Promise<string | null> {
  const { current } = await preferences();
  const [row] = await db()<{ id: string }[]>`select id from channels order by (id = ${current ?? ''}) desc, created_at limit 1`;
  return row?.id ?? null;
}

const iso = (d: Date | null) => d?.toISOString() ?? null;

export async function loadWorkspace(): Promise<Workspace> {
  const sql = db();
  const id = await currentChannelId();
  const [prefs, secrets, pcs, channels] = await Promise.all([
    preferences(),
    savedSecrets(),
    companions(),
    sql<{ id: string; title: string; thumb: string | null }[]>`select id, title, thumb from channels order by title`,
  ]);
  const base: Workspace = {
    demo: false, stamp: 'none', channels: [...channels], channel: null, report: null, items: [], videos: [], finds: [], rivals: [], lessons: [], comments: [], jobs: [], approvals: 0,
    companions: pcs.map((c) => ({ ...c, lastSeen: iso(c.lastSeen) })),
    setup: { secrets, redirectUri: redirectUri(), publicUrl: env().PUBLIC_URL, brain: prefs.brain, dailyOn: prefs.dailyOn, dailyHour: prefs.dailyHour, timeZone: prefs.timeZone },
  };
  if (!id) return base;
  // Taken before the data, so a change in between shows up as a newer stamp and not as a missed one.
  const stamp = await loadStamp(id);

  const [c, [synced], [report], items, videos, finds, rivals, lessons, comments, jobs, approvals] = await Promise.all([
    loadChannel(id),
    sql<{ at: Date | null }[]>`select synced_at as at from channels where id = ${id}`,
    sql<{ day: string; data: Omit<NonNullable<Workspace['report']>, 'day'> }[]>`select day::text, data from reports where channel_id = ${id} order by day desc limit 1`,
    sql<(Omit<Item, 'plannedFor' | 'updatedAt' | 'result'> & { plannedFor: Date | null; updatedAt: Date })[]>`
      select id, kind, status, title, idea, pack, clip, planned_for as "plannedFor", video_id as "videoId", error, updated_at as "updatedAt"
      from items where channel_id = ${id} and status <> 'rejected' order by updated_at desc limit 80`,
    sql<(Omit<Video, 'publishedAt' | 'at30' | 'reasons'> & { publishedAt: Date; reasons: Video['reasons'] | null })[]>`
      select id, title, published_at as "publishedAt", duration, privacy, stats, retention, drops, reasons from videos where channel_id = ${id} order by published_at desc`,
    sql<(Omit<Find, 'publishedAt'> & { publishedAt: Date })[]>`
      select id, rival_id as "rivalId", rival, title, views, usual, ratio, published_at as "publishedAt", duration, notes from finds where channel_id = ${id} order by ratio desc limit 40`,
    sql<Workspace['rivals']>`select id, title, subs from rivals where channel_id = ${id} order by title`,
    sql<Workspace['lessons']>`select id, text, source from lessons where channel_id = ${id} order by id desc limit 100`,
    sql<(Omit<Workspace['comments'][number], 'at'> & { at: Date })[]>`
      select id, video_id as "videoId", video, author, text, likes, reply, at from comments where channel_id = ${id} and not done order by likes desc, at desc limit 40`,
    loadJobs(id),
    approvalsInARow(id),
  ]);
  const byId = new Map(videos.map((v) => [v.id, v]));
  return {
    ...base,
    stamp,
    channel: { ...c, syncedAt: iso(synced?.at ?? null) },
    report: report ? { ...report.data, day: report.day } : null,
    items: items.map((i) => {
      const v = i.videoId ? byId.get(i.videoId) : undefined;
      return { ...i, plannedFor: iso(i.plannedFor), updatedAt: i.updatedAt.toISOString(), result: v ? { views: v.stats.views, avgPercent: v.stats.avgPercent } : null };
    }),
    videos: videos.map((v) => ({ ...v, publishedAt: v.publishedAt.toISOString(), reasons: v.reasons ?? [], at30: watchingAt(v.retention, v.duration, 30) })),
    finds: finds.map((f) => ({ ...f, publishedAt: f.publishedAt.toISOString() })),
    rivals: [...rivals],
    lessons: [...lessons],
    comments: comments.map((x) => ({ ...x, at: x.at.toISOString() })),
    jobs,
    approvals,
  };
}

/** Changes whenever something the desk shows has changed. */
export async function loadStamp(channelId: string): Promise<string> {
  const [s] = await db()<{ stamp: string }[]>`select concat_ws(':', (select max(updated_at) from items where channel_id = ${channelId}), (select count(*) from items where channel_id = ${channelId} and status <> 'rejected'),
    (select max(finished_at) from jobs where channel_id = ${channelId}), (select string_agg(id::text, ',') from companions where last_seen > now() - interval '60 seconds')) as stamp`;
  return s!.stamp;
}

/** Active jobs, plus the last one that finished so a failure stays visible. */
export async function loadJobs(channelId: string): Promise<JobView[]> {
  return [...(await db()<JobView[]>`
    select id, kind, crew, status, step, error from jobs where channel_id = ${channelId} and (status in ('waiting', 'running') or id = (select max(id) from jobs where channel_id = ${channelId}))
    order by id`)];
}
