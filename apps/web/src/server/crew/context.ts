import { aboutChannel, ageInDays, type ChannelVoice, describeFinds, describeMine, type Drop, type StudyNotes, watchingAt, type CurvePoint } from '@nightcrew/core';
import { db } from '../db.ts';
import { UserError } from '../errors.ts';
import { type ChannelStats, EMPTY_PROFILE, EMPTY_STATS, type Profile, type Reason, type VideoStats } from '../types.ts';

export async function loadChannel(id: string) {
  const [c] = await db()<{ id: string; title: string; profile: Partial<Profile>; stats: Partial<ChannelStats> }[]>`select id, title, profile, stats from channels where id = ${id}`;
  if (!c) throw new UserError('That channel is no longer connected.');
  return { id: c.id, title: c.title, profile: { ...EMPTY_PROFILE, ...c.profile }, stats: { ...EMPTY_STATS, ...c.stats } };
}

export function voiceOf(c: { title: string; profile: Profile }): ChannelVoice {
  const { niche, language, rules, style, voice } = c.profile;
  return { title: c.title, niche, language, rules, style, voice };
}

export async function about(c: { id: string; title: string; profile: Profile }): Promise<string> {
  const lessons = await db()<{ text: string }[]>`select text from lessons where channel_id = ${c.id} order by id desc limit 40`;
  return aboutChannel(voiceOf(c), lessons.map((l) => l.text));
}

export async function mine(channelId: string, limit = 12): Promise<string> {
  const rows = await db()<{ title: string; duration: number; at: Date; stats: VideoStats; retention: CurvePoint[] | null; drops: Drop[]; reasons: Reason[] | null }[]>`
    select title, duration, published_at as at, stats, retention, drops, reasons from videos
    where channel_id = ${channelId} and privacy = 'public' order by published_at desc limit ${limit}`;
  return describeMine(rows.map((v) => ({
    title: v.title,
    duration: v.duration,
    ageDays: ageInDays(v.at.toISOString()),
    views: v.stats.views,
    avgPercent: v.stats.avgPercent,
    ctr: v.stats.ctr,
    at30: watchingAt(v.retention, v.duration, 30),
    drops: v.drops,
    reasons: Object.fromEntries((v.reasons ?? []).map((r) => [r.at, r.why])),
  })));
}

export async function finds(channelId: string, limit = 20): Promise<string> {
  const rows = await db()<{ id: string; title: string; channel: string; duration: number; views: number; ratio: number; notes: StudyNotes | null }[]>`
    select id, title, rival as channel, duration, views, ratio, notes from finds where channel_id = ${channelId} order by ratio desc limit ${limit}`;
  return describeFinds(rows);
}
