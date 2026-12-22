import {
  type Feed,
  type FeedVideo,
  feedPaths,
  joinFeeds,
  parseFeed,
  unescapeXml,
  usualFor,
  usualViews,
  type VideoFacts,
} from '@nightcrew/core';
import type { ChannelFacts } from '@nightcrew/core/studio';
import { env } from './env.ts';
import { UserError } from './errors.ts';

/** What anyone can see on YouTube, read without a key: channel pages and the feed each channel publishes. */
async function page(path: string): Promise<string> {
  for (let attempt = 1; ; attempt++) {
    let res: Response | undefined;
    try {
      // The consent cookie skips YouTube's cookie page for servers in Europe.
      res = await fetch(`${env().YOUTUBE_WEB}${path}`, {
        headers: { 'Accept-Language': 'en', Cookie: 'SOCS=CAI' },
        signal: AbortSignal.timeout(20_000),
        cache: 'no-store',
      });
    } catch {
      /* no answer, handled below like a server error */
    }
    if (res?.ok) return res.text();
    if (res?.status === 404) throw new UserError('YouTube has nothing at that address.', 'missing');
    // The feeds answer with a server error now and then, and are fine a moment later.
    if (attempt >= 3)
      throw new UserError('YouTube is not answering our server right now. Try again in a few minutes.', 'offline');
    await new Promise((r) => setTimeout(r, 1200 * attempt));
  }
}

/** Accepts only a YouTube channel address or @handle, and only ever asks YouTube. */
export function channelPath(input: string): string | null {
  const t = input.trim();
  const handle = /^@[\p{L}\p{M}\p{N}._-]{2,60}$/u;
  if (handle.test(t)) return `/${encodeURIComponent(t)}`;
  if (/^UC[\w-]{22}$/.test(t)) return `/channel/${t}`;
  let url: URL;
  try {
    url = new URL(/^https?:/i.test(t) ? t : `https://${t}`);
  } catch {
    return null;
  }
  if (!/^(www\.|m\.)?youtube\.com$/i.test(url.hostname)) return null;
  const [first = '', second = ''] = url.pathname
    .split('/')
    .filter(Boolean)
    .map((x) => {
      try {
        return decodeURIComponent(x);
      } catch {
        return '';
      }
    });
  if (handle.test(first)) return `/${encodeURIComponent(first)}`;
  if (first === 'channel' && /^UC[\w-]{22}$/.test(second)) return `/channel/${second}`;
  if ((first === 'c' || first === 'user') && /^[\p{L}\p{M}\p{N}._-]{1,80}$/u.test(second))
    return `/${first}/${encodeURIComponent(second)}`;
  return null;
}

export interface PublicChannel {
  id: string;
  title: string;
  thumb: string | null;
}
export async function findPublic(input: string): Promise<PublicChannel> {
  const bare = input.trim();
  // A name without its @ is what people type most often.
  const path = channelPath(bare) ?? channelPath(`@${bare.replace(/^@/, '')}`);
  if (!path) throw new UserError(`“${input}” is not a channel. Use its @handle or its full link.`);
  const html = await page(path).catch((e: unknown) => {
    throw e instanceof UserError && e.code === 'missing'
      ? new UserError(`YouTube has no channel called “${input}”. Check the @handle.`)
      : e;
  });
  const meta = (name: string) =>
    unescapeXml(new RegExp(`<meta property="og:${name}" content="([^"]*)"`).exec(html)?.[1] ?? '');
  const id = path.startsWith('/channel/')
    ? path.slice(9)
    : /"(?:externalId|channelId|browseId)":"(UC[\w-]{22})"/.exec(html)?.[1];
  if (!id) throw new UserError(`Could not find the channel behind “${input}”. Try its full link.`);
  return {
    id,
    title: meta('title') || (await readFeed(feedPaths(id).all)).title || bare,
    thumb: meta('image').startsWith('https://') ? meta('image') : null,
  };
}

const readFeed = async (path: string): Promise<Feed> => parseFeed(await page(path));

/** The newest uploads of a channel: up to 15 long videos and 15 Shorts, each marked for what it is. */
export async function feedOf(channelId: string): Promise<{ title: string; videos: FeedVideo[] }> {
  const paths = feedPaths(channelId);
  const kind = (path: string, short: boolean) =>
    readFeed(path)
      .then((f): Feed => ({ ...f, videos: f.videos.map((v) => ({ ...v, short })) }))
      // A channel without Shorts, or without long videos, has no such playlist.
      .catch((e: unknown): Feed => {
        if (e instanceof UserError && e.code === 'missing') return { title: '', videos: [] };
        throw e;
      });
  const [all, long, short] = await Promise.all([readFeed(paths.all), kind(paths.long, false), kind(paths.short, true)]);
  return { title: all.title, videos: joinFeeds([all, long, short]) };
}

/** Feed entries in the shape the rest of the app uses. The feed does not give lengths. */
export async function publicUploads(channelId: string): Promise<VideoFacts[]> {
  const { title, videos } = await feedOf(channelId);
  return videos.map((v) => ({
    ...v,
    channelId,
    channelTitle: title,
    duration: 0,
    comments: 0,
    live: false,
    privacy: 'public',
  }));
}

// ---- lookups by visitors of the Studio

const kept = new Map<string, { at: number; facts: ChannelFacts }>();
let recent: number[] = [];

/** Open to everyone, so it is counted, remembered for ten minutes and never stored. */
export async function publicChannel(input: string): Promise<ChannelFacts> {
  const path = channelPath(input);
  if (!path) throw new UserError('Use a YouTube channel link, such as youtube.com/@name.');
  const now = Date.now();
  const hit = kept.get(path);
  if (hit && now - hit.at < 600_000) return hit.facts;
  recent = recent.filter((t) => now - t < 60_000);
  if (recent.length >= 20) throw new UserError('Too many lookups right now. Try again in a minute.');
  recent.push(now);

  const { id, title } = await findPublic(input);
  const videos = await publicUploads(id);
  const usual = usualViews(videos);
  const ratio = (v: VideoFacts) => {
    const base = usualFor(v, usual);
    return base ? Math.round((v.views / base) * 10) / 10 : null;
  };
  const facts: ChannelFacts = {
    title,
    videos: videos
      .slice(0, 15)
      .map((v) => ({ title: v.title, views: v.views, published: v.publishedAt, ratio: ratio(v) })),
  };
  if (kept.size > 500) kept.clear();
  kept.set(path, { at: now, facts });
  return facts;
}
