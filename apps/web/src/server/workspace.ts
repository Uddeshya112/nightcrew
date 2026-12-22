import { type Memory, pace, watchingAt } from '@nightcrew/core';
import { companions } from './companion.ts';
import { loadChannel, loadVideos } from './crew/context.ts';
import { approvalsInARow } from './crew/index.ts';
import { db } from './db.ts';
import { env } from './env.ts';
import { loadMemories, record } from './memory.ts';
import { preferences, savedSecrets } from './settings.ts';
import type { ChangeView, Find, Item, JobView, MessageView, RunView, Workspace } from './types.ts';
import { redirectUri } from './youtube.ts';

export async function currentChannelId(): Promise<string | null> {
  const { current } = await preferences();
  const [row] = await db()<
    { id: string }[]
  >`select id from channels order by (id = ${current ?? ''}) desc, created_at limit 1`;
  return row?.id ?? null;
}

const iso = (d: Date | null) => d?.toISOString() ?? null;
/** The driver gives dates as objects. The desk gets them as text. */
type Dated<T, K extends keyof T> = Omit<T, K> & { [P in K]: null extends T[P] ? Date | null : Date };

export async function loadWorkspace(): Promise<Workspace> {
  const sql = db();
  const id = await currentChannelId();
  const [prefs, secrets, pcs, channels, usage] = await Promise.all([
    preferences(),
    savedSecrets(),
    companions(),
    sql<Workspace['channels']>`select id, title, thumb from channels order by title`,
    sql<
      Workspace['usage']
    >`select model, calls, spent from usage where day = (now() at time zone 'America/Los_Angeles')::date order by calls desc`,
  ]);
  const base: Workspace = {
    demo: false,
    now: new Date().toISOString(),
    stamp: 'none',
    channels: [...channels],
    channel: null,
    report: null,
    items: [],
    videos: [],
    finds: [],
    rivals: [],
    memories: [],
    changes: [],
    waitingEvents: 0,
    record: { checked: 0, inside: 0, lean: 'even' },
    comments: [],
    messages: [],
    runs: [],
    usage: [...usage],
    approvals: 0,
    companions: pcs.map((c) => ({ ...c, lastSeen: iso(c.lastSeen) })),
    setup: {
      secrets,
      redirectUri: redirectUri(),
      publicUrl: env().PUBLIC_URL,
      brain: prefs.brain,
      dailyOn: prefs.dailyOn,
      dailyHour: prefs.dailyHour,
      timeZone: prefs.timeZone,
    },
  };
  if (!id) return base;
  // Taken before the data, so a change in between shows up as a newer stamp and not as a missed one.
  const stamp = await loadStamp(id);

  const [
    c,
    [seen],
    [report],
    items,
    { rows: videos, ratio },
    finds,
    rivals,
    memories,
    changes,
    [events],
    track,
    comments,
    messages,
    runs,
    readings,
    approvals,
  ] = await Promise.all([
    loadChannel(id),
    sql<{ at: Date | null; thumb: string | null }[]>`select synced_at as at, thumb from channels where id = ${id}`,
    sql<
      { day: string; data: Omit<NonNullable<Workspace['report']>, 'day'> }[]
    >`select day::text, data from reports where channel_id = ${id} order by day desc limit 1`,
    sql<Dated<Omit<Item, 'result'>, 'plannedFor' | 'updatedAt'>[]>`
      select id, kind, status, title, idea, pack, clip, steps, voice_seconds as "voiceSeconds", planned_for as "plannedFor", video_id as "videoId", error, forecast, outcome, used, closest, updated_at as "updatedAt",
        coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'note', v.note, 'at', v.at) order by v.id desc) from versions v where v.item_id = items.id), '[]') as versions
      from items where channel_id = ${id} and status <> 'rejected' order by updated_at desc limit 120`,
    loadVideos(id),
    sql<Dated<Find, 'publishedAt'>[]>`
      select id, rival_id as "rivalId", rival, title, views, usual, ratio, pace, published_at as "publishedAt", duration, short, notes from finds where channel_id = ${id} order by ratio desc limit 40`,
    sql<Workspace['rivals']>`select id, title, subs from rivals where channel_id = ${id} order by title`,
    loadMemories(id),
    sql<
      Dated<ChangeView, 'at'>[]
    >`select id, action, memory_id as "memoryId", text, why, undone, at from memory_changes where channel_id = ${id} order by id desc limit 30`,
    sql<{ n: number }[]>`select count(*)::int as n from memory_events where channel_id = ${id} and not reviewed`,
    record(id),
    sql<
      Dated<Workspace['comments'][number], 'at'>[]
    >`select id, video_id as "videoId", video, author, text, likes, reply, at from comments where channel_id = ${id} and not done order by likes desc, at desc limit 60`,
    sql<
      Dated<MessageView, 'at'>[]
    >`select id, role, text, sources, offer, at from (select * from messages where channel_id = ${id} order by id desc limit 40) m order by id`,
    loadRuns(id),
    sql<
      { id: string; day: string; views: number }[]
    >`select video_id as id, day::text, views from readings where owner_id = ${id} and day > current_date - 8`,
    approvalsInARow(id),
  ]);
  const climbing = pace(readings);
  const byId = new Map(videos.map((v) => [v.id, v]));
  return {
    ...base,
    stamp,
    channel: {
      id,
      title: c.title,
      thumb: seen?.thumb ?? null,
      profile: c.profile,
      stats: c.stats,
      syncedAt: iso(seen?.at ?? null),
    },
    report: report ? { ...report.data, day: report.day } : null,
    items: items.map((i) => {
      const v = i.videoId ? byId.get(i.videoId) : undefined;
      return {
        ...i,
        plannedFor: iso(i.plannedFor),
        updatedAt: i.updatedAt.toISOString(),
        result: v ? { views: v.stats.views, avgPercent: v.stats.avgPercent, ratio: ratio(v) } : null,
      };
    }),
    videos: videos.map((v) => ({
      id: v.id,
      title: v.title,
      duration: v.duration,
      short: v.short,
      privacy: v.privacy,
      stats: v.stats,
      retention: v.retention,
      drops: v.drops,
      publishedAt: v.at.toISOString(),
      reasons: v.reasons ?? [],
      at30: watchingAt(v.retention, v.duration, 30),
      ratio: ratio(v),
      pace: climbing.get(v.id) ?? null,
    })),
    finds: finds.map((f) => ({ ...f, publishedAt: f.publishedAt.toISOString() })),
    rivals: [...rivals],
    memories: memories as Memory[],
    changes: changes.map((x) => ({ ...x, at: x.at.toISOString() })),
    waitingEvents: events?.n ?? 0,
    record: track,
    comments: comments.map((x) => ({ ...x, at: x.at.toISOString() })),
    messages: messages.map((x) => ({ ...x, at: x.at.toISOString() })),
    runs,
    approvals,
  };
}

/** Changes whenever something the desk shows has changed. */
export async function loadStamp(channelId: string): Promise<string> {
  const [s] = await db()<
    { stamp: string }[]
  >`select concat_ws(':', (select max(updated_at) from items where channel_id = ${channelId}), (select count(*) from items where channel_id = ${channelId} and status <> 'rejected'),
    (select max(finished_at) from jobs where channel_id = ${channelId}), (select max(id) from messages where channel_id = ${channelId}), (select count(*) from memories where channel_id = ${channelId} and active),
    (select string_agg(id::text, ',') from companions where last_seen > now() - interval '60 seconds')) as stamp`;
  return s!.stamp;
}

type RunRow = Dated<RunView, 'runAfter' | 'startedAt' | 'finishedAt' | 'createdAt'>;
const runColumns = () =>
  db()`id, kind, crew, status, step, error, run_after as "runAfter", started_at as "startedAt", finished_at as "finishedAt", created_at as "createdAt"`;
const readRun = (r: RunRow): RunView => ({
  ...r,
  runAfter: iso(r.runAfter),
  startedAt: iso(r.startedAt),
  finishedAt: iso(r.finishedAt),
  createdAt: r.createdAt.toISOString(),
});
async function loadRuns(channelId: string): Promise<RunView[]> {
  const rows = await db()<
    RunRow[]
  >`select ${runColumns()}, log from jobs where channel_id = ${channelId} order by id desc limit 30`;
  return rows.map(readRun);
}
/** Active jobs, plus the last one that finished so a failure stays visible. */
export async function loadJobs(channelId: string): Promise<JobView[]> {
  const rows = await db()<RunRow[]>`
    select ${runColumns()}, '[]'::jsonb as log from jobs where channel_id = ${channelId} and (status in ('waiting', 'running') or id = (select max(id) from jobs where channel_id = ${channelId})) order by id`;
  return rows.map((r) => {
    const { id, kind, crew, status, step, error, runAfter } = readRun(r);
    return { id, kind, crew, status, step, error, runAfter };
  });
}
