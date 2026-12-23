import {
  ageInDays,
  buildPack,
  checkPrompt,
  describeRecord,
  isoDay,
  measuredBriefing,
  Package,
  packagePrompt,
  Report,
  recycledLines,
  repeats,
  reportPrompt,
  Script,
  type StoryDna,
  scriptPrompt,
  tellsStories,
  tidyForecast,
  usualFor,
  Verdict,
  type VideoPack,
  watchingAt,
} from '@nightcrew/core';
import { db, json } from '../db.ts';
import { messageOf, UserError } from '../errors.ts';
import { markUsed, noveltyOf, record, rememberStory } from '../memory.ts';
import type { Step } from '../queue.ts';
import { think } from '../think.ts';
import type { Evidence, ItemIdea } from '../types.ts';
import { about, finds, loadChannel, loadVideos, mine, voiceOf } from './context.ts';

const saveReport = (channelId: string, data: object) =>
  db()`insert into reports values (${channelId}, ${isoDay(new Date())}, ${json(data)}) on conflict (channel_id, day) do update set data = excluded.data`;

/** The fingerprints and scripts of what was already made here, newest first. */
async function toldBefore(channelId: string, exceptItem = 0): Promise<{ dna: StoryDna[]; scripts: string[] }> {
  const rows = await db()<{ dna: StoryDna | null; scenes: { voice: string }[] | null }[]>`
    select idea->'dna' as dna, pack->'scenes' as scenes from items where channel_id = ${channelId} and id <> ${exceptItem} order by id desc limit 40`;
  return {
    dna: rows.flatMap((r) => (r.dna ? [r.dna] : [])),
    scripts: rows.flatMap((r) => (r.scenes ? [r.scenes.map((s) => s.voice).join(' ')] : [])),
  };
}

/** Today's report and three ideas, each tied to the evidence it came from. */
export async function writeReport(channelId: string, step: Step): Promise<{ id: number; score: number }[]> {
  await step.as('penn');
  await step('Writing today’s report and ideas');
  const c = await loadChannel(channelId);
  const w = c.stats.windows;
  const existing = await db()<
    { title: string }[]
  >`select title from items where channel_id = ${channelId} order by id desc limit 30`;
  const comments = await db()<
    { text: string }[]
  >`select left(text, 200) as text from comments where channel_id = ${channelId} order by likes desc limit 15`;
  const found = await finds(channelId);
  const intro = await about(c, `ideas for the next videos. ${found.slice(0, 1500)}`, 'research');
  const ask = {
    about: intro.text,
    mine: await mine(channelId),
    finds: found,
    windows: w
      ? (['views', 'minutes', 'subs'] as const).map((k) => `${k}: ${w.now[k]} (before ${w.before[k]})`).join('; ')
      : 'no data yet',
    existing: existing.map((i) => i.title),
    comments: comments.map((x) => x.text),
    record: describeRecord(await record(channelId)),
    mix: c.profile.mix,
  };
  const told = (await toldBefore(channelId)).dna;
  const { value: r, brain } = await think(reportPrompt({ ...ask, told }), Report, step);
  // Code decides what is new. A repeated story gets one more try and is otherwise left out.
  let ideas = r.ideas;
  if (tellsStories(intro.text)) {
    const fresh: typeof r.ideas = [];
    const rejected: string[] = [];
    const keep = (list: typeof r.ideas) => {
      for (const idea of list) {
        const why = repeats(idea.dna, [...fresh.flatMap((f) => (f.dna ? [f.dna] : [])), ...told]);
        if (why.length) rejected.push(`"${idea.title}": ${why.join('; ')}`);
        else if (fresh.length < 3) fresh.push(idea);
      }
    };
    keep(r.ideas);
    if (rejected.length) {
      await step('Replacing ideas that repeat an earlier story');
      try {
        keep((await think(reportPrompt({ ...ask, told, rejected }), Report, step)).value.ideas);
      } catch (e) {
        if (!(e instanceof UserError)) throw e;
        await step.skip(messageOf(e));
      }
    }
    if (fresh.length < Math.min(3, r.ideas.length))
      await step.skip('Some ideas repeated earlier stories, so they were left out');
    ideas = fresh;
  }
  const known = await db()<Evidence[]>`select id, title, rival, ratio from finds where channel_id = ${channelId}`;
  const made: { id: number; score: number }[] = [];
  for (const { from, kind, forecast, used, ...idea } of ideas) {
    // A model can cite a video or a memory that does not exist. Only real ones are kept as evidence.
    const full: ItemIdea = { ...idea, brain, evidence: from.flatMap((id) => known.find((k) => k.id === id) ?? []) };
    const near = await noveltyOf(channelId, `${idea.title}. ${idea.story} ${idea.hook}`);
    const [row] = await db()<
      { id: number }[]
    >`insert into items (channel_id, kind, status, title, idea, forecast, used, closest)
      values (${channelId}, ${kind}, 'needs_you', ${idea.title}, ${json(full)}, ${json(tidyForecast(forecast))}, ${json(await markUsed(channelId, used, intro.memories))}, ${json(near)}) returning id`;
    made.push({ id: row!.id, score: near?.tooClose ? 0 : idea.score });
  }
  const { ideas: _, ...rest } = r;
  await saveReport(channelId, { ...rest, brain });
  return made;
}

/** The report the numbers can write by themselves, for a night without any AI. */
export async function writeMeasuredReport(channelId: string): Promise<void> {
  const c = await loadChannel(channelId);
  const { rows, usual, ratio } = await loadVideos(channelId);
  const found = await db()<
    { title: string; rival: string; ratio: number }[]
  >`select title, rival, ratio from finds where channel_id = ${channelId} order by ratio desc limit 4`;
  const videos = rows
    .filter((v) => v.privacy === 'public')
    .map((v) => ({
      title: v.title,
      short: v.short ?? undefined,
      duration: v.duration,
      views: v.stats.views,
      ageDays: ageInDays(v.at.toISOString()),
      ratio: usualFor(v, usual) ? ratio(v) : null,
      at30: watchingAt(v.retention, v.duration, 30),
      ctr: v.stats.ctr,
      drops: v.drops,
    }));
  await saveReport(channelId, {
    ...measuredBriefing({
      videos,
      usual,
      windows: c.stats.windows,
      finds: [...found],
      publicOnly: c.stats.source !== 'owner',
    }),
    brain: 'numbers',
  });
}

/** Script, upload package and an independent check, saved together so a half-written pack never shows. */
export async function writePack(itemId: number, note: string, step: Step): Promise<void> {
  const [it] = await db()<
    {
      channel_id: string;
      kind: 'long' | 'short';
      title: string;
      idea: ItemIdea;
      pack: VideoPack | null;
      used: number[];
    }[]
  >`
    update items set status = 'making', error = null, updated_at = now() where id = ${itemId} and kind <> 'clip' returning channel_id, kind, title, idea, pack, used`;
  if (!it) throw new UserError('That idea is no longer on the board.');
  const c = await loadChannel(it.channel_id);
  const outline = `${it.title}. ${it.idea.story ?? ''} ${it.idea.hook ?? ''} ${note}`;
  const wanted = it.idea.minutes || (it.kind === 'short' ? 0.8 : 5);
  const minutes = Math.min(Math.max(wanted, 0.4), it.kind === 'short' ? 0.95 : 15);

  await step.as('penn');
  await step(`Writing the script for “${it.title}”`);
  const studied = await finds(it.channel_id, 15, true);
  const intro = await about(c, outline, 'write');
  const told = await toldBefore(it.channel_id, itemId);
  const reused = (s: { scenes: { voice: string }[] }) =>
    recycledLines(s.scenes.map((x) => x.voice).join(' '), told.scripts);
  const first = await think(
    scriptPrompt({
      studied,
      about: intro.text,
      idea: { title: it.idea.title ?? it.title, story: it.idea.story ?? it.title, hook: it.idea.hook ?? '' },
      minutes,
      mine: await mine(it.channel_id, 6),
      note,
      previous: note ? it.pack?.scenes : undefined,
      told: told.dna,
    }),
    Script,
    step,
  );
  let script = first.value;
  const { brain } = first;
  await step('Writing titles, thumbnails, description and tags');
  const niche = await finds(it.channel_id, 10);
  const { value: pack } = await think(packagePrompt(intro.text, script.scenes, niche), Package, step);
  await step.as('marshal');
  await step('Checking the script against your rules and YouTube’s');
  const checking = (await about(c, outline, 'check')).text;
  let { value: verdict } = await think(
    checkPrompt(checking, script.scenes, pack.titles, niche, told.dna),
    Verdict,
    step,
  );
  // Anything weak, unoriginal or repeated gets one rewrite. If that fails, the first script stands, marked.
  const weak = verdict.checks.filter(
    (c) => !c.ok && ['hook', 'pace', 'twist', 'original', 'template'].includes(c.name),
  );
  const carried = reused(script);
  if (carried.length)
    weak.push({
      name: 'template',
      ok: false,
      note: `Say these differently, an earlier script used them: ${carried.join('; ')}`,
    });
  if (weak.length) {
    try {
      await step('Rewriting the weak parts');
      const better = await think(
        scriptPrompt({
          about: intro.text,
          idea: { title: it.idea.title ?? it.title, story: it.idea.story ?? it.title, hook: it.idea.hook ?? '' },
          minutes,
          mine: await mine(it.channel_id, 6),
          studied,
          told: told.dna,
          note: [note, ...weak.map((c) => `Fix this: ${c.note}`)].filter(Boolean).join('. '),
          previous: script.scenes,
        }),
        Script,
        step,
      );
      const again = await think(
        checkPrompt(checking, better.value.scenes, pack.titles, niche, told.dna),
        Verdict,
        step,
      );
      script = better.value;
      verdict = again.value;
    } catch (e) {
      if (!(e instanceof UserError)) throw e;
      await step.skip(messageOf(e));
    }
  }
  const story = verdict.story || it.idea.story || it.title;
  const near = await noveltyOf(it.channel_id, story, itemId);

  const done = {
    ...buildPack({
      channel: voiceOf(c),
      kind: it.kind,
      targetMinutes: minutes,
      script,
      pack,
      verdict: { ...verdict, story },
      closest: near,
      recycled: told.scripts.length ? reused(script) : undefined,
    }),
    brain,
  };
  const used = [...new Set([...it.used, ...(await markUsed(it.channel_id, script.used, intro.memories))])];
  if (it.pack) await db()`insert into versions (item_id, pack, note) values (${itemId}, ${json(it.pack)}, ${note})`;
  // A new script needs a new recording, so the production steps start over.
  await db()`update items set status = 'ready', pack = ${json(done)}, used = ${json(used)}, closest = ${json(near)}, steps = '{}', voice_seconds = null, updated_at = now() where id = ${itemId}`;
  await rememberStory(it.channel_id, { type: 'item', id: String(itemId), title: it.title }, story);
}

/** Puts an item back in the owner's hands with the reason, instead of leaving it stuck in "making". */
export async function returnItem(itemId: number, error: unknown): Promise<void> {
  await db()`update items set status = case when pack is null then 'needs_you' else 'ready' end, error = ${typeof error === 'string' ? error : messageOf(error)}, updated_at = now() where id = ${itemId} and status = 'making'`;
}
/** The job goes on by itself later, so the item stays where it is and says until when. */
export async function holdItem(itemId: number, message: string): Promise<void> {
  await db()`update items set error = ${message}, updated_at = now() where id = ${itemId} and status = 'making'`;
}
