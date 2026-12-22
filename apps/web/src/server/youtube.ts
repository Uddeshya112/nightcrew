import { createHash } from 'node:crypto';
import { type CurvePoint, type DayRow, isoSeconds, type VideoFacts } from '@nightcrew/core';
import { seal, token, unseal } from './crypto.ts';
import { db } from './db.ts';
import { env } from './env.ts';
import { LimitReached, UserError } from './errors.ts';
import { secret } from './settings.ts';
import { findPublic, publicUploads } from './youtube-public.ts';

/** Read-only scopes: nothing in this app can change a channel. */
const SCOPES = [
  'https://www.googleapis.com/auth/youtube.readonly',
  'https://www.googleapis.com/auth/yt-analytics.readonly',
];

function explain(status: number, body: string): UserError {
  let reason = '';
  let message = '';
  try {
    const parsed = JSON.parse(body) as {
      error?: string | { message?: string; status?: string; errors?: { reason?: string }[] };
      error_description?: string;
    };
    if (typeof parsed.error === 'object') {
      reason = parsed.error.errors?.[0]?.reason ?? parsed.error.status ?? '';
      message = parsed.error.message ?? '';
    } else {
      reason = parsed.error ?? '';
      message = parsed.error_description ?? '';
    }
  } catch {
    message = body.slice(0, 200);
  }
  message = message.replace(/<[^>]+>/g, '');
  switch (reason) {
    case 'quotaExceeded':
    case 'dailyLimitExceeded':
      return new LimitReached(
        'Today’s free YouTube quota is used up. It resets at midnight Pacific time (about 1 pm in India).',
        reason,
      );
    case 'invalid_grant':
      return new LimitReached(
        'YouTube access has expired. Reconnect the channel in Settings. If this happens every 7 days, set your Google app to “In production”.',
        reason,
      );
    case 'accessNotConfigured':
    case 'SERVICE_DISABLED':
      return new LimitReached('Enable both “YouTube Data API v3” and “YouTube Analytics API” in Google Cloud.', reason);
    case 'invalid_client':
    case 'unauthorized_client':
      return new LimitReached('The Google client ID or secret is wrong. Enter them again in Settings.', reason);
    case 'redirect_uri_mismatch':
      return new LimitReached(`Add ${redirectUri()} as an authorised redirect URI in Google Cloud.`, reason);
    default:
      return new UserError(`YouTube refused the request (${status}): ${message || reason}`, reason);
  }
}

async function request<T>(url: string, init: RequestInit = {}): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    let res: Response;
    try {
      res = await fetch(url, { ...init, signal: AbortSignal.timeout(40_000), cache: 'no-store' });
    } catch {
      if (attempt < 3) {
        await new Promise((r) => setTimeout(r, 1500 * attempt));
        continue;
      }
      throw new UserError('Could not reach YouTube. Try again in a few minutes.', 'offline');
    }
    if (res.ok) return (await res.json()) as T;
    const body = await res.text();
    if (res.status >= 500 && attempt < 3) {
      await new Promise((r) => setTimeout(r, 1500 * attempt));
      continue;
    }
    throw explain(res.status, body);
  }
}

// ---- connecting a channel (OAuth with PKCE) ---------------------------------

export const redirectUri = () => `${env().PUBLIC_URL}/api/youtube/callback`;

/** Returns Google's consent address and a sealed note to keep in a cookie until the answer comes. */
export async function beginConnect(): Promise<{ url: string; pending: string }> {
  const id = await secret('google_client_id');
  if (!id || !(await secret('google_client_secret')))
    throw new UserError('Save your Google client ID and secret first.');
  const state = token(24);
  const verifier = token(48);
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.search = new URLSearchParams({
    client_id: id,
    redirect_uri: redirectUri(),
    response_type: 'code',
    scope: SCOPES.join(' '),
    access_type: 'offline',
    prompt: 'consent select_account',
    state,
    code_challenge: createHash('sha256').update(verifier).digest('base64url'),
    code_challenge_method: 'S256',
  }).toString();
  return { url: url.toString(), pending: seal(JSON.stringify({ state, verifier, at: Date.now() })) };
}

interface Tokens {
  access_token: string;
  expires_in: number;
  refresh_token?: string;
  scope?: string;
}
interface ChannelResource {
  id: string;
  snippet: { title: string; thumbnails?: { default?: { url?: string } } };
  statistics: { subscriberCount?: string; viewCount?: string; videoCount?: string };
}

export async function finishConnect(code: string, state: string, pending: string | undefined): Promise<string> {
  let saved: { state: string; verifier: string; at: number };
  try {
    saved = JSON.parse(unseal(pending ?? '')) as typeof saved;
  } catch {
    throw new UserError('This connection attempt has expired. Start again from Settings.');
  }
  if (saved.state !== state || Date.now() - saved.at > 15 * 60_000)
    throw new UserError('This connection attempt has expired. Start again from Settings.');
  const t = await request<Tokens>(env().GOOGLE_TOKEN_URL, {
    method: 'POST',
    body: new URLSearchParams({
      code,
      client_id: (await secret('google_client_id')) ?? '',
      client_secret: (await secret('google_client_secret')) ?? '',
      redirect_uri: redirectUri(),
      grant_type: 'authorization_code',
      code_verifier: saved.verifier,
    }),
  });
  if (!t.refresh_token || !SCOPES.every((s) => t.scope?.includes(s)))
    throw new UserError('Both permissions are needed. Connect again and tick both boxes on Google’s page.');
  const me = await request<{ items?: ChannelResource[] }>(
    `${env().YOUTUBE_API}/channels?part=snippet,statistics&mine=true`,
    { headers: { Authorization: `Bearer ${t.access_token}` } },
  );
  const ch = me.items?.[0];
  if (!ch) throw new UserError('That Google account has no YouTube channel.');
  await db()`insert into channels (id, title, thumb, refresh_token) values (${ch.id}, ${ch.snippet.title}, ${ch.snippet.thumbnails?.default?.url ?? null}, ${seal(t.refresh_token)})
    on conflict (id) do update set title = excluded.title, thumb = excluded.thumb, refresh_token = excluded.refresh_token`;
  access.set(ch.id, { token: t.access_token, until: Date.now() + (t.expires_in - 120) * 1000 });
  return ch.id;
}

/**
 * How well a channel can be read. `owner` is the owner's sign-in, with private numbers such as retention.
 * `key` is a plain API key, with everything public. `public` needs nothing and sees the newest uploads.
 */
export type Access = 'owner' | 'key' | 'public';
export async function accessOf(channelId: string): Promise<Access> {
  const [row] = await db()<
    { signed_in: boolean }[]
  >`select refresh_token is not null as signed_in from channels where id = ${channelId}`;
  return row?.signed_in ? 'owner' : (await secret('google_api_key')) ? 'key' : 'public';
}

const access = new Map<string, { token: string; until: number }>();
async function accessToken(channelId: string): Promise<string> {
  const have = access.get(channelId);
  if (have && have.until > Date.now()) return have.token;
  const [row] = await db()<
    { refresh_token: string | null }[]
  >`select refresh_token from channels where id = ${channelId}`;
  if (!row?.refresh_token) throw new LimitReached('This channel is not connected. Connect it in Settings.');
  const t = await request<Tokens>(env().GOOGLE_TOKEN_URL, {
    method: 'POST',
    body: new URLSearchParams({
      client_id: (await secret('google_client_id')) ?? '',
      client_secret: (await secret('google_client_secret')) ?? '',
      refresh_token: unseal(row.refresh_token),
      grant_type: 'refresh_token',
    }),
  });
  access.set(channelId, { token: t.access_token, until: Date.now() + (t.expires_in - 120) * 1000 });
  return t.access_token;
}

// ---- YouTube Data API ---------------------------------------------------------

async function data<T>(channelId: string, path: string, params: Record<string, string>): Promise<T> {
  if ((await accessOf(channelId)) === 'owner')
    return request<T>(`${env().YOUTUBE_API}/${path}?${new URLSearchParams(params)}`, {
      headers: { Authorization: `Bearer ${await accessToken(channelId)}` },
    });
  const key = await secret('google_api_key');
  if (!key) throw new UserError('This needs a Google API key. Add one in Settings.', 'needs-key');
  return request<T>(`${env().YOUTUBE_API}/${path}?${new URLSearchParams({ ...params, key })}`);
}

export interface ChannelSummary {
  id: string;
  title: string;
  thumb: string | null;
  subs: number | null;
  views: number | null;
  videos: number | null;
}
export async function channelById(as: string, id: string): Promise<ChannelSummary | undefined> {
  if ((await accessOf(as)) === 'public') return { ...(await findPublic(id)), subs: null, views: null, videos: null };
  const c = (await data<{ items?: ChannelResource[] }>(as, 'channels', { part: 'snippet,statistics', id })).items?.[0];
  return (
    c && {
      id: c.id,
      title: c.snippet.title,
      thumb: c.snippet.thumbnails?.default?.url ?? null,
      subs: Number(c.statistics.subscriberCount ?? 0),
      views: Number(c.statistics.viewCount ?? 0),
      videos: Number(c.statistics.videoCount ?? 0),
    }
  );
}

export async function findChannel(as: string, input: string): Promise<{ id: string; title: string; subs: number }> {
  if ((await accessOf(as)) === 'public') return { ...(await findPublic(input)), subs: 0 };
  const id = /(UC[\w-]{22})/.exec(input)?.[1];
  const handle = /@([^/?\s]+)/.exec(input)?.[1] ?? input.replace(/\/+$/, '').split('/').at(-1) ?? '';
  const r = await data<{ items?: ChannelResource[] }>(as, 'channels', {
    part: 'snippet,statistics',
    ...(id ? { id } : { forHandle: `@${decodeURIComponent(handle)}` }),
  });
  const c = r.items?.[0];
  if (!c) throw new UserError(`No channel called “${input}”. Use its @handle or full link.`);
  return { id: c.id, title: c.snippet.title, subs: Number(c.statistics.subscriberCount ?? 0) };
}

interface VideoResource {
  id: string;
  snippet: {
    title: string;
    publishedAt: string;
    channelId: string;
    channelTitle: string;
    liveBroadcastContent?: string;
  };
  contentDetails: { duration?: string };
  statistics?: { viewCount?: string; likeCount?: string; commentCount?: string };
  status?: { privacyStatus?: string };
}
export async function videoDetails(as: string, ids: string[]): Promise<VideoFacts[]> {
  const out: VideoFacts[] = [];
  for (let i = 0; i < ids.length; i += 50) {
    const r = await data<{ items?: VideoResource[] }>(as, 'videos', {
      part: 'snippet,contentDetails,statistics,status',
      id: ids.slice(i, i + 50).join(','),
      maxResults: '50',
    });
    for (const v of r.items ?? []) {
      out.push({
        id: v.id,
        title: v.snippet.title,
        channelId: v.snippet.channelId,
        channelTitle: v.snippet.channelTitle,
        publishedAt: v.snippet.publishedAt,
        duration: isoSeconds(v.contentDetails.duration),
        views: Number(v.statistics?.viewCount ?? 0),
        likes: Number(v.statistics?.likeCount ?? 0),
        comments: Number(v.statistics?.commentCount ?? 0),
        live: (v.snippet.liveBroadcastContent ?? 'none') !== 'none',
        privacy: v.status?.privacyStatus ?? 'public',
      });
    }
  }
  return out;
}

export async function uploads(as: string, channelId: string, max: number): Promise<VideoFacts[]> {
  if ((await accessOf(as)) === 'public') return publicUploads(channelId);
  // Every channel's uploads are a playlist named after it.
  const playlistId = `UU${channelId.slice(2)}`;
  const [ids, shorts] = await Promise.all([
    playlistIds(as, playlistId, max),
    playlistIds(as, `UUSH${channelId.slice(2)}`, 50),
  ]);
  const isShort = new Set(shorts);
  // The list of Shorts settles what is one. Beyond its end, the length has to do.
  return (await videoDetails(as, ids)).map((v) => ({
    ...v,
    short: isShort.has(v.id) || (shorts.length < 50 ? false : undefined),
  }));
}
async function playlistIds(as: string, playlistId: string, max: number): Promise<string[]> {
  const ids: string[] = [];
  let pageToken = '';
  do {
    let r: { items?: { contentDetails: { videoId: string } }[]; nextPageToken?: string };
    try {
      r = await data(as, 'playlistItems', {
        part: 'contentDetails',
        playlistId,
        maxResults: String(Math.min(50, max - ids.length)),
        ...(pageToken && { pageToken }),
      });
    } catch (e) {
      if (e instanceof UserError && e.code === 'playlistNotFound') return []; // a channel with no uploads of this kind
      throw e;
    }
    ids.push(...(r.items ?? []).map((x) => x.contentDetails.videoId));
    pageToken = r.nextPageToken ?? '';
  } while (pageToken && ids.length < max);
  return ids;
}

export async function searchVideos(
  as: string,
  q: string,
  since: Date,
  region: string,
  language: string,
): Promise<string[]> {
  const r = await data<{ items?: { id: { videoId?: string } }[] }>(as, 'search', {
    part: 'id',
    q,
    type: 'video',
    order: 'viewCount',
    maxResults: '25',
    regionCode: region,
    relevanceLanguage: language,
    publishedAfter: since.toISOString().replace(/\.\d+Z$/, 'Z'),
  });
  return (r.items ?? []).flatMap((x) => x.id.videoId ?? []);
}

export interface CommentFacts {
  id: string;
  author: string;
  text: string;
  likes: number;
  at: string;
}
/** Comments need a plain API key: the read-only sign-in is not allowed to list them. */
export async function videoComments(ownChannel: string, videoId: string, key: string): Promise<CommentFacts[]> {
  interface Thread {
    id: string;
    snippet: {
      topLevelComment: {
        snippet: {
          authorDisplayName?: string;
          textDisplay?: string;
          likeCount?: number;
          publishedAt: string;
          authorChannelId?: { value?: string };
        };
      };
    };
  }
  try {
    const r = await request<{ items?: Thread[] }>(
      `${env().YOUTUBE_API}/commentThreads?${new URLSearchParams({ part: 'snippet', videoId, order: 'relevance', maxResults: '20', textFormat: 'plainText', key })}`,
    );
    return (r.items ?? []).flatMap((t) => {
      const s = t.snippet.topLevelComment.snippet;
      return s.authorChannelId?.value === ownChannel
        ? []
        : [
            {
              id: t.id,
              author: s.authorDisplayName ?? '',
              text: (s.textDisplay ?? '').slice(0, 600),
              likes: s.likeCount ?? 0,
              at: s.publishedAt,
            },
          ];
    });
  } catch (e) {
    if (e instanceof UserError && ['commentsDisabled', 'videoNotFound'].includes(e.code)) return [];
    throw e;
  }
}

// ---- YouTube Analytics API ------------------------------------------------------

type Row = Record<string, string | number>;
async function report(channelId: string, params: Record<string, string>): Promise<Row[]> {
  const r = await request<{ columnHeaders?: { name: string }[]; rows?: (string | number)[][] }>(
    `${env().ANALYTICS_API}?${new URLSearchParams({ ids: 'channel==MINE', ...params })}`,
    {
      headers: { Authorization: `Bearer ${await accessToken(channelId)}` },
    },
  );
  const names = (r.columnHeaders ?? []).map((h) => h.name);
  return (r.rows ?? []).map((row) => Object.fromEntries(row.map((v, i) => [names[i] ?? String(i), v])));
}

const forVideos = (ids: string[], end: string) => ({
  startDate: '2005-02-14',
  endDate: end,
  dimensions: 'video',
  filters: `video==${ids.join(',')}`,
  sort: '-views',
  maxResults: '200',
});

export async function videoTotals(channelId: string, ids: string[], end: string) {
  const rows = await report(channelId, {
    ...forVideos(ids, end),
    metrics: 'views,estimatedMinutesWatched,averageViewDuration,averageViewPercentage,subscribersGained,shares',
  });
  return new Map(
    rows.map((r) => [
      String(r.video),
      {
        minutes: Number(r.estimatedMinutesWatched),
        avgSeconds: Number(r.averageViewDuration),
        avgPercent: Number(r.averageViewPercentage),
        subs: Number(r.subscribersGained),
        shares: Number(r.shares),
      },
    ]),
  );
}
export async function clickRates(channelId: string, ids: string[], end: string) {
  const rows = await report(channelId, {
    ...forVideos(ids, end),
    metrics: 'views,videoThumbnailImpressions,videoThumbnailImpressionsClickRate',
  });
  return rows.map((r) => ({
    id: String(r.video),
    impressions: Number(r.videoThumbnailImpressions),
    rate: r.videoThumbnailImpressionsClickRate == null ? null : Number(r.videoThumbnailImpressionsClickRate),
  }));
}
export async function dailyTotals(channelId: string, start: string, end: string): Promise<DayRow[]> {
  const rows = await report(channelId, {
    startDate: start,
    endDate: end,
    dimensions: 'day',
    metrics: 'views,estimatedMinutesWatched,subscribersGained,subscribersLost',
    sort: 'day',
  });
  return rows.map((r) => ({
    day: String(r.day),
    views: Number(r.views),
    minutes: Number(r.estimatedMinutesWatched),
    subsGained: Number(r.subscribersGained),
    subsLost: Number(r.subscribersLost),
  }));
}
export async function trafficSources(channelId: string, start: string, end: string) {
  const rows = await report(channelId, {
    startDate: start,
    endDate: end,
    dimensions: 'insightTrafficSourceType',
    metrics: 'views,estimatedMinutesWatched',
    sort: '-views',
  });
  return rows.map((r) => ({ source: String(r.insightTrafficSourceType), views: Number(r.views) }));
}
export async function retention(channelId: string, videoId: string, end: string): Promise<CurvePoint[]> {
  const rows = await report(channelId, {
    startDate: '2008-07-01',
    endDate: end,
    dimensions: 'elapsedVideoTimeRatio',
    metrics: 'audienceWatchRatio,relativeRetentionPerformance',
    filters: `video==${videoId}`,
  });
  return rows
    .map((r): CurvePoint => [Number(r.elapsedVideoTimeRatio), Number(r.audienceWatchRatio)])
    .sort((a, b) => a[0] - b[0]);
}
