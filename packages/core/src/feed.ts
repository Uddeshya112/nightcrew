import { median } from './analysis.ts';

/**
 * YouTube publishes a feed for every channel: the 15 newest uploads with views and likes, no key needed.
 * A channel's long videos and its Shorts each have a playlist of their own, named after the channel.
 */
export interface FeedVideo {
  id: string;
  title: string;
  views: number;
  likes: number;
  publishedAt: string;
  short: boolean;
}
export interface Feed {
  title: string;
  videos: FeedVideo[];
}
export const feedPaths = (channelId: string) => {
  const tail = channelId.slice(2);
  return {
    all: `/feeds/videos.xml?channel_id=${channelId}`,
    long: `/feeds/videos.xml?playlist_id=UULF${tail}`,
    short: `/feeds/videos.xml?playlist_id=UUSH${tail}`,
  };
};

const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
export const unescapeXml = (s: string) =>
  s.replace(/&(?:#(\d+)|#x([\da-f]+)|(amp|lt|gt|quot|apos));/gi, (_, dec?: string, hex?: string, name?: string) =>
    name ? NAMED[name.toLowerCase()]! : String.fromCodePoint(Number.parseInt((dec ?? hex)!, dec ? 10 : 16)),
  );
const tag = (xml: string, name: string) =>
  unescapeXml(new RegExp(`<${name}[^>]*>([^<]*)</${name}>`).exec(xml)?.[1] ?? '').trim();

export function parseFeed(xml: string): Feed {
  const [head = '', ...entries] = xml.split('<entry>');
  return {
    title: tag(head, 'title'),
    videos: entries.flatMap((e) => {
      const id = tag(e, 'yt:videoId');
      const publishedAt = tag(e, 'published');
      if (!/^[\w-]{11}$/.test(id) || Number.isNaN(Date.parse(publishedAt))) return [];
      return [
        {
          id,
          title: tag(e, 'title'),
          publishedAt,
          views: Number(/<media:statistics[^>]*views="(\d+)"/.exec(e)?.[1] ?? 0),
          likes: Number(/<media:starRating[^>]*count="(\d+)"/.exec(e)?.[1] ?? 0),
          short: /<link[^>]*href="[^"]*\/shorts\//.test(e),
        },
      ];
    }),
  };
}
/** Joins feeds of the same channel, newest first, each video once. */
export function joinFeeds(feeds: Feed[]): FeedVideo[] {
  const all = new Map(feeds.flatMap((f) => f.videos).map((v) => [v.id, v]));
  return [...all.values()].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
}

export interface Snapshot {
  id: string;
  day: string;
  views: number;
}
/** Views gained per day between the two latest readings of each video. */
export function pace(readings: Snapshot[]): Map<string, number> {
  const by = new Map<string, Snapshot[]>();
  for (const r of readings) by.set(r.id, [...(by.get(r.id) ?? []), r]);
  const out = new Map<string, number>();
  for (const [id, rows] of by) {
    const [b, a] = rows
      .sort((x, y) => x.day.localeCompare(y.day))
      .slice(-2)
      .reverse();
    if (!a || !b) continue;
    const days = (Date.parse(b.day) - Date.parse(a.day)) / 86_400_000;
    if (days > 0) out.set(id, Math.max(0, Math.round((b.views - a.views) / days)));
  }
  return out;
}
/** Total views gained across all videos on each day that has a reading for the day before. */
export function gainedPerDay(readings: Snapshot[]): { day: string; views: number }[] {
  const by = new Map<string, Map<string, number>>();
  for (const r of readings) by.set(r.day, (by.get(r.day) ?? new Map()).set(r.id, r.views));
  const days = [...by.keys()].sort();
  return days.slice(1).map((day, i) => {
    const [now, before] = [by.get(day)!, by.get(days[i]!)!];
    const gap = Math.max(1, (Date.parse(day) - Date.parse(days[i]!)) / 86_400_000);
    // A video seen for the first time is new, so all of its views count.
    const views = [...now].reduce((t, [id, v]) => t + Math.max(0, v - (before.get(id) ?? 0)), 0);
    return { day, views: Math.round(views / gap) };
  });
}
/** How fast a video climbs against the others: 3 means three times the middle pace. */
export function paceRatio(id: string, paces: Map<string, number>): number | null {
  const mine = paces.get(id);
  const usual = median([...paces.values()].filter((n) => n > 0));
  return mine == null || !usual || paces.size < 4 ? null : Math.round((mine / usual) * 10) / 10;
}
