import {
  aboutChannel,
  ageInDays,
  type ChannelVoice,
  type CurvePoint,
  type Drop,
  describeFinds,
  describeMine,
  type Memory,
  type StudyNotes,
  type Usual,
  usualFor,
  usualViews,
  type VideoFacts,
  watchingAt,
} from '@nightcrew/core';
import { AGENTS, type Stage } from '@nightcrew/core/studio';
import { db } from '../db.ts';
import { UserError } from '../errors.ts';
import { recallFor } from '../memory.ts';
import { EMPTY_PROFILE, EMPTY_STATS } from '../profile.ts';
import type { ChannelStats, Profile, Reason, VideoStats } from '../types.ts';

export async function loadChannel(id: string) {
  const [c] = await db()<
    { id: string; title: string; profile: Partial<Profile>; stats: Partial<ChannelStats> }[]
  >`select id, title, profile, stats from channels where id = ${id}`;
  if (!c) throw new UserError('That channel is no longer connected.');
  return {
    id: c.id,
    title: c.title,
    profile: { ...EMPTY_PROFILE, ...c.profile },
    stats: { ...EMPTY_STATS, ...c.stats },
  };
}
export type LoadedChannel = Awaited<ReturnType<typeof loadChannel>>;

export function voiceOf(c: { title: string; profile: Profile }): ChannelVoice {
  const { niche, language, rules, style, voice } = c.profile;
  return { title: c.title, niche, language, rules, style, voice };
}

/** The opening of every prompt: the channel, what the memory has to say about this task, and the crew's own craft rules. */
export async function about(
  c: LoadedChannel,
  task: string,
  stage?: Stage,
  exceptItem?: number,
): Promise<{ text: string; memories: Memory[] }> {
  const memories = await recallFor(c.id, task, exceptItem);
  const skills = stage
    ? AGENTS.filter((a) => a.stage === stage && c.profile.skills.includes(a.id)).flatMap((a) => a.rules)
    : [];
  return { text: aboutChannel(voiceOf(c), memories, skills), memories };
}

interface VideoRow {
  id: string;
  title: string;
  duration: number;
  short: boolean | null;
  at: Date;
  privacy: string;
  stats: VideoStats;
  retention: CurvePoint[] | null;
  drops: Drop[];
  reasons: Reason[] | null;
}
export async function loadVideos(
  channelId: string,
): Promise<{ rows: VideoRow[]; usual: Usual; ratio: (v: VideoRow) => number | null }> {
  const rows = [
    ...(await db()<VideoRow[]>`
    select id, title, duration, short, published_at as at, privacy, stats, retention, drops, reasons from videos where channel_id = ${channelId} order by published_at desc`),
  ];
  const facts = (v: VideoRow): VideoFacts => ({
    id: v.id,
    title: v.title,
    channelId,
    channelTitle: '',
    publishedAt: v.at.toISOString(),
    duration: v.duration,
    short: v.short ?? undefined,
    views: v.stats.views,
    likes: 0,
    comments: 0,
    live: false,
    privacy: v.privacy,
  });
  const usual = usualViews(rows.filter((v) => v.privacy === 'public').map(facts));
  return {
    rows,
    usual,
    ratio: (v) => {
      const base = usualFor(v, usual);
      return base ? Math.round((v.stats.views / base) * 10) / 10 : null;
    },
  };
}

export async function mine(channelId: string, limit = 12): Promise<string> {
  const { rows, ratio } = await loadVideos(channelId);
  return describeMine(
    rows
      .filter((v) => v.privacy === 'public')
      .slice(0, limit)
      .map((v) => ({
        id: v.id,
        title: v.title,
        duration: v.duration,
        short: v.short,
        ageDays: ageInDays(v.at.toISOString()),
        views: v.stats.views,
        ratio: ratio(v),
        avgPercent: v.stats.avgPercent,
        ctr: v.stats.ctr,
        at30: watchingAt(v.retention, v.duration, 30),
        drops: v.drops,
        reasons: Object.fromEntries((v.reasons ?? []).map((r) => [r.at, r.why])),
      })),
  );
}

export async function finds(channelId: string, limit = 60, full = false): Promise<string> {
  const rows = await db()<
    {
      id: string;
      title: string;
      channel: string;
      duration: number;
      short: boolean | null;
      views: number;
      ratio: number;
      notes: StudyNotes | null;
    }[]
  >`
    select id, title, rival as channel, duration, short, views, ratio, notes from finds where channel_id = ${channelId} order by (notes is not null) desc, rival_id in (select id from rivals where channel_id = ${channelId}) desc nulls last, ratio desc limit ${limit}`;
  return describeFinds(rows, full);
}
