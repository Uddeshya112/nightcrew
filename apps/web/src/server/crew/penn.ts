import { buildPack, checkPrompt, isoDay, Package, packagePrompt, Report, reportPrompt, Script, scriptPrompt, Verdict, type CrewId, type VideoPack } from '@nightcrew/core';
import { db, json } from '../db.ts';
import { messageOf, UserError } from '../errors.ts';
import { type Step, think } from '../think.ts';
import type { Evidence, ItemIdea } from '../types.ts';
import { about, finds, loadChannel, mine, voiceOf } from './context.ts';

type CrewStep = Step & { as: (crew: CrewId) => Promise<void> };

/** Today's report and three ideas, each tied to the evidence it came from. */
export async function writeReport(channelId: string, step: CrewStep): Promise<{ id: number; score: number }[]> {
  await step.as('penn');
  await step('Writing today’s report and ideas');
  const c = await loadChannel(channelId);
  const w = c.stats.windows;
  const existing = await db()<{ title: string }[]>`select title from items where channel_id = ${channelId} order by id desc limit 30`;
  const comments = await db()<{ text: string }[]>`select left(text, 200) as text from comments where channel_id = ${channelId} order by likes desc limit 15`;
  const { value: r, brain } = await think(
    reportPrompt({
      about: await about(c),
      mine: await mine(channelId),
      finds: await finds(channelId),
      windows: w ? (['views', 'minutes', 'subs'] as const).map((k) => `${k}: ${w.now[k]} (before ${w.before[k]})`).join('; ') : 'no data yet',
      existing: existing.map((i) => i.title),
      comments: comments.map((x) => x.text),
      mix: c.profile.mix,
    }),
    Report,
    step,
  );
  const known = await db()<Evidence[]>`select id, title, rival, ratio from finds where channel_id = ${channelId}`;
  const made: { id: number; score: number }[] = [];
  for (const { from, kind, ...idea } of r.ideas) {
    // A model can cite a video that does not exist. Only real finds are kept as evidence.
    const full: ItemIdea = { ...idea, brain, evidence: from.flatMap((id) => known.find((k) => k.id === id) ?? []) };
    const [row] = await db()<{ id: number }[]>`insert into items (channel_id, kind, status, title, idea) values (${channelId}, ${kind}, 'needs_you', ${idea.title}, ${json(full)}) returning id`;
    made.push({ id: row!.id, score: idea.score });
  }
  const { ideas: _, ...rest } = r;
  await db()`insert into reports values (${channelId}, ${isoDay(new Date())}, ${json({ ...rest, brain })}) on conflict (channel_id, day) do update set data = excluded.data`;
  return made;
}

/** Script, upload package and an independent check, saved together so a half-written pack never shows. */
export async function writePack(itemId: number, note: string, step: CrewStep): Promise<void> {
  const [it] = await db()<{ channel_id: string; kind: 'long' | 'short'; title: string; idea: ItemIdea; pack: VideoPack | null }[]>`
    update items set status = 'making', error = null, updated_at = now() where id = ${itemId} and kind <> 'clip' returning channel_id, kind, title, idea, pack`;
  if (!it) throw new UserError('That idea is no longer on the board.');
  const c = await loadChannel(it.channel_id);
  const context = await about(c);
  const wanted = it.idea.minutes || (it.kind === 'short' ? 0.8 : 5);
  const minutes = Math.min(Math.max(wanted, 0.4), it.kind === 'short' ? 0.95 : 15);

  await step.as('penn');
  await step(`Writing the script for “${it.title}”`);
  const { value: script, brain } = await think(
    scriptPrompt({
      about: context,
      idea: { title: it.idea.title ?? it.title, story: it.idea.story ?? it.title, hook: it.idea.hook ?? '' },
      minutes,
      mine: await mine(it.channel_id, 6),
      note,
      previous: note ? it.pack?.scenes : undefined,
    }),
    Script,
    step,
  );
  await step('Writing titles, thumbnails, description and tags');
  const niche = await finds(it.channel_id, 10);
  const { value: pack } = await think(packagePrompt(context, script.scenes, niche), Package, step);
  await step.as('marshal');
  await step('Checking the script against your rules and YouTube’s');
  const { value: verdict } = await think(checkPrompt(context, script.scenes, pack.titles, niche), Verdict, step);

  const done = { ...buildPack({ channel: voiceOf(c), kind: it.kind, targetMinutes: minutes, script, pack, verdict }), brain };
  await db()`update items set status = 'ready', pack = ${json(done)}, updated_at = now() where id = ${itemId}`;
}

/** Puts an item back in the owner's hands with the reason, instead of leaving it stuck in "making". */
export async function returnItem(itemId: number, error: unknown): Promise<void> {
  await db()`update items set status = case when pack is null then 'needs_you' else 'ready' end, error = ${typeof error === 'string' ? error : messageOf(error)}, updated_at = now() where id = ${itemId} and status = 'making'`;
}
