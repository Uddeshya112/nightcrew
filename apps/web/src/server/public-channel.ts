import { median } from '@nightcrew/core';
import type { ChannelFacts } from '@nightcrew/core/studio';
import { env } from './env.ts';
import { UserError } from './errors.ts';

const kept = new Map<string, { at: number; facts: ChannelFacts }>();
let recent: number[] = [];

async function page(path: string): Promise<string> {
  let res: Response;
  try {
    // The consent cookie skips YouTube's cookie page for servers in Europe.
    res = await fetch(`${env().YOUTUBE_WEB}${path}`, { headers: { 'Accept-Language': 'en', Cookie: 'SOCS=CAI' }, signal: AbortSignal.timeout(15_000), cache: 'no-store' });
  } catch {
    throw new UserError('YouTube did not answer. Continue without the channel link, or try again.');
  }
  if (res.status === 404) throw new UserError('YouTube has no channel at that link.');
  if (!res.ok) throw new UserError('YouTube did not show this channel to our server. Continue without the link.');
  return res.text();
}
const plain = (s: string) => s.replace(/&(amp|lt|gt|quot|#39);/g, (_, e: string) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" })[e]!);
const tag = (xml: string, name: string) => plain(new RegExp(`<${name}[^>]*>([^<]*)</${name}>`).exec(xml)?.[1] ?? '');

/** Accepts only a YouTube channel address or @handle, and only ever asks YouTube. */
export function channelPath(input: string): string | null {
  const t = input.trim();
  const handle = /^@[\p{L}\p{M}\p{N}._-]{2,60}$/u;
  if (handle.test(t)) return `/${encodeURIComponent(t)}`;
  let url: URL;
  try { url = new URL(/^https?:/i.test(t) ? t : `https://${t}`); } catch { return null; }
  if (!/^(www\.|m\.)?youtube\.com$/i.test(url.hostname)) return null;
  const [first = '', second = ''] = url.pathname.split('/').filter(Boolean).map((x) => { try { return decodeURIComponent(x); } catch { return ''; } });
  if (handle.test(first)) return `/${encodeURIComponent(first)}`;
  if (first === 'channel' && /^UC[\w-]{22}$/.test(second)) return `/channel/${second}`;
  if ((first === 'c' || first === 'user') && /^[\p{L}\p{M}\p{N}._-]{1,80}$/u.test(second)) return `/${first}/${encodeURIComponent(second)}`;
  return null;
}

export async function publicChannel(input: string): Promise<ChannelFacts> {
  const path = channelPath(input);
  if (!path) throw new UserError('Use a YouTube channel link, such as youtube.com/@name.');
  const now = Date.now();
  const hit = kept.get(path);
  if (hit && now - hit.at < 600_000) return hit.facts;
  recent = recent.filter((t) => now - t < 60_000);
  if (recent.length >= 20) throw new UserError('Too many lookups right now. Try again in a minute.');
  recent.push(now);

  const id = path.startsWith('/channel/') ? path.slice(9) : /"(?:externalId|channelId|browseId)":"(UC[\w-]{22})"/.exec(await page(path))?.[1];
  if (!id) throw new UserError('Could not find the channel behind that link. Continue without it.');
  const feed = await page(`/feeds/videos.xml?channel_id=${id}`);
  const videos = feed.split('<entry>').slice(1).map((e) => ({ title: tag(e, 'title'), views: Number(/<media:statistics views="(\d+)"/.exec(e)?.[1] ?? 0), published: tag(e, 'published') })).filter((v) => v.title);
  const settled = videos.filter((v) => now - Date.parse(v.published) > 4 * 86_400_000).map((v) => v.views);
  const usual = settled.length >= 4 ? median(settled) : 0;
  const facts: ChannelFacts = { title: tag(feed, 'title'), videos: videos.map((v) => ({ ...v, ratio: usual ? Math.round((v.views / usual) * 10) / 10 : null })) };
  if (kept.size > 200) kept.clear();
  kept.set(path, { at: now, facts });
  return facts;
}
