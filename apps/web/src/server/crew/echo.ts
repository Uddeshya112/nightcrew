import { Replies, repliesPrompt } from '@nightcrew/core';
import { db } from '../db.ts';
import { UserError } from '../errors.ts';
import { secret } from '../settings.ts';
import { type Step, think } from '../think.ts';
import * as yt from '../youtube.ts';
import { about, loadChannel } from './context.ts';

/** Saves comments on the six newest public videos. Without a Google API key there is nothing to read. */
export async function readComments(channelId: string, step: Step): Promise<boolean> {
  const key = await secret('google_api_key');
  if (!key) return false;
  await step('Reading new comments');
  const videos = await db()<{ id: string; title: string }[]>`select id, title from videos where channel_id = ${channelId} and privacy = 'public' order by published_at desc limit 6`;
  for (const v of videos) {
    for (const c of await yt.videoComments(channelId, v.id, key)) {
      await db()`insert into comments (id, channel_id, video_id, video, author, text, likes, at) values (${c.id}, ${channelId}, ${v.id}, ${v.title}, ${c.author}, ${c.text}, ${c.likes}, ${c.at})
        on conflict (id) do update set likes = excluded.likes`;
    }
  }
  return true;
}

export async function draftReplies(channelId: string, step: Step): Promise<void> {
  if (!(await readComments(channelId, step))) throw new UserError('Add a Google API key in Settings to read comments.');
  const rows = await db()<{ id: string; video: string; text: string }[]>`select id, video, text from comments where channel_id = ${channelId} and not done and reply is null order by likes desc limit 25`;
  if (!rows.length) return;
  await step(`Drafting ${rows.length} replies`);
  const { value } = await think(repliesPrompt(await about(await loadChannel(channelId)), rows), Replies, step);
  for (const r of value.replies) {
    const c = rows[r.n - 1];
    if (c) await db()`update comments set reply = ${r.reply} where id = ${c.id}`;
  }
}
