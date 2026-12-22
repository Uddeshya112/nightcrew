'use server';

import {
  Answer,
  askPrompt,
  type Cadence,
  type CrewId,
  DEFAULT_CADENCE,
  type MemoryKind,
  nextFreeSlot,
  productionFiles,
  readClock,
  STAGES,
  STEP_IDS,
  type StepId,
  type StepsDone,
  safeName,
  stageOf,
  type VideoPack,
} from '@nightcrew/core';
import { AGENTS } from '@nightcrew/core/studio';
import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';
import { z } from 'zod';
import { newPairingCode, onPc } from './companion.ts';
import { about, finds, loadChannel, mine, voiceOf } from './crew/context.ts';
import { approvalsInARow } from './crew/index.ts';
import { db, json } from './db.ts';
import { env } from './env.ts';
import { messageOf, UserError } from './errors.ts';
import { forgetModels, gemini, models } from './gemini.ts';
import { canEdit, forgetStory, happened, remember, undoChange } from './memory.ts';
import { isOwner, leave } from './owner.ts';
import { APPROVALS_NEEDED } from './profile.ts';
import { enqueue, silent } from './queue.ts';
import { preferences, SECRET_KEYS, savePreferences, saveSecret } from './settings.ts';
import { think } from './think.ts';
import type { ItemIdea, Profile } from './types.ts';
import { currentChannelId } from './workspace.ts';
import { beginConnect, findChannel } from './youtube.ts';
import { findPublic } from './youtube-public.ts';

export interface Outcome {
  ok: boolean;
  message?: string;
  url?: string;
  code?: string;
}

/** Every action goes through here: owner only, problems come back as readable text, pages refresh. */
// biome-ignore lint/suspicious/noConfusingVoidType: most actions have nothing to say when they worked
async function guarded(run: () => Promise<Outcome | string | void>): Promise<Outcome> {
  if (!(await isOwner())) return { ok: false, message: 'Open your private link on this device first.' };
  try {
    const r = await run();
    revalidatePath('/desk', 'layout');
    return typeof r === 'string' ? { ok: true, message: r } : (r ?? { ok: true });
  } catch (e) {
    if (e instanceof z.ZodError) return { ok: false, message: e.issues[0]?.message ?? 'Check what you entered.' };
    if (!(e instanceof UserError)) console.error(e);
    return { ok: false, message: messageOf(e) };
  }
}
async function channel(): Promise<string> {
  const id = await currentChannelId();
  if (!id) throw new UserError('Add your channel first.');
  return id;
}
const text = (max: number, min = 0, what = 'This') =>
  z.string().trim().min(min, `${what} is too short.`).max(max, `${what} is too long.`);
const number = z.coerce.number().int().positive();

// ---- running the crew

const RUN = {
  daily: 'ledger',
  sync: 'ledger',
  research: 'scout',
  suggest: 'scout',
  replies: 'echo',
  review: 'marshal',
} as const satisfies Record<string, CrewId>;
export async function runCrew(kind: keyof typeof RUN) {
  return guarded(async () => {
    const k = z.enum(['daily', 'sync', 'research', 'suggest', 'replies', 'review']).parse(kind);
    await enqueue(k, RUN[k], await channel());
  });
}
export async function retryJob(id: number) {
  return guarded(async () => {
    const [j] = await db()<
      { kind: string; crew: CrewId; payload: Record<string, unknown> }[]
    >`select kind, crew, payload from jobs where id = ${number.parse(id)} and channel_id = ${await channel()} and status = 'failed'`;
    if (!j) throw new UserError('That run is not waiting for another try.');
    if (j.kind === 'pack')
      await db()`update items set status = 'making', error = null where id = ${number.parse(j.payload.itemId)} and status in ('needs_you', 'ready')`;
    await enqueue(j.kind, j.crew, await channel(), j.payload);
  });
}
export async function explainVideo(videoId: string) {
  return guarded(async () =>
    enqueue('explain', 'ledger', await channel(), { videoId: z.string().max(20).parse(videoId) }),
  );
}
export async function cutShorts(form: { file: string; count: number; frame: 'blur' | 'crop' }) {
  return guarded(async () => {
    const p = z
      .object({
        file: z.string().min(1).max(300),
        count: z.coerce.number().int().min(1).max(8),
        frame: z.enum(['blur', 'crop']),
      })
      .parse(form);
    await enqueue('clips', 'splice', await channel(), p);
  });
}

// ---- the pipeline

interface Moved {
  id: number;
  title: string;
  kind: 'long' | 'short' | 'clip';
  idea: ItemIdea;
}
/** Moves an item only from the states where the move makes sense, so double clicks do nothing twice. */
async function moveItem(
  id: number,
  from: string[],
  change: { status: string; approved?: boolean; reason?: string; videoId?: string | null; plannedFor?: string | null },
): Promise<Moved> {
  const [it] = await db()<Moved[]>`
    update items set status = ${change.status}, approved = approved or ${change.approved ?? false}, reason = coalesce(${change.reason ?? null}, reason),
      video_id = coalesce(${change.videoId ?? null}, video_id), planned_for = coalesce(${change.plannedFor ?? null}, planned_for), error = null, updated_at = now()
    where id = ${id} and channel_id = ${await channel()} and status = any(${from}) returning id, title, kind, idea`;
  if (!it) throw new UserError('That has already moved on. The page is up to date now.');
  return it;
}
async function freeSlot(channelId: string, kind: Moved['kind']): Promise<string | null> {
  const [{ profile }, { timeZone }, taken] = await Promise.all([
    loadChannel(channelId),
    preferences(),
    db()<
      { at: Date }[]
    >`select planned_for as at from items where channel_id = ${channelId} and planned_for > now() and status in ('making', 'ready')`,
  ]);
  return nextFreeSlot(
    kind,
    profile.cadence,
    timeZone,
    taken.map((t) => t.at.toISOString()),
  );
}

export async function approve(id: number) {
  return guarded(async () => {
    const channelId = await channel();
    const [it] = await db()<
      { kind: Moved['kind'] }[]
    >`select kind from items where id = ${number.parse(id)} and channel_id = ${channelId}`;
    const slot = it ? await freeSlot(channelId, it.kind) : null;
    const moved = await moveItem(number.parse(id), ['needs_you'], {
      status: it?.kind === 'clip' ? 'ready' : 'making',
      approved: true,
      plannedFor: slot,
    });
    if (moved.kind === 'clip') return;
    await happened(channelId, `The creator approved the idea “${moved.title}”: ${moved.idea.story ?? ''}`, {
      type: 'item',
      id: String(moved.id),
      note: moved.title,
    });
    await enqueue('pack', 'penn', channelId, { itemId: moved.id });
  });
}
export async function reject(id: number, reason: string) {
  return guarded(async () => {
    const channelId = await channel();
    const why = text(300).parse(reason);
    const it = await moveItem(number.parse(id), ['needs_you', 'ready'], { status: 'rejected', reason: why });
    await db()`delete from previews where item_id = ${it.id}`;
    await forgetStory(channelId, 'item', String(it.id));
    const evidence = { type: 'item' as const, id: String(it.id), note: `Turned down “${it.title}”` };
    await happened(
      channelId,
      `The creator turned down “${it.title}”: ${it.idea.story ?? ''} Reason: ${why || 'not given'}`,
      evidence,
    );
    if (why)
      await remember(channelId, { kind: 'taste', text: `Turned down “${it.title}”: ${why}`, evidence: [evidence] });
  });
}
export async function requestChange(id: number, note: string) {
  return guarded(async () => {
    const channelId = await channel();
    const change = text(2000, 3, 'The change').parse(note);
    const it = await moveItem(number.parse(id), ['ready'], { status: 'making' });
    const evidence = { type: 'item' as const, id: String(it.id), note: `Change to “${it.title}”` };
    await remember(channelId, {
      kind: 'taste',
      text: `Asked to change “${it.title}”: ${change.slice(0, 600)}`,
      evidence: [evidence],
    });
    await happened(channelId, `The creator asked for a change to “${it.title}”: ${change}`, evidence);
    await enqueue('pack', 'penn', channelId, { itemId: it.id, note: change });
  });
}
async function addIdea(
  channelId: string,
  p: { text: string; kind: 'long' | 'short'; minutes: number; title?: string; at?: string },
  start: boolean,
): Promise<number> {
  const title = (p.title || p.text.split(/\r?\n/)[0]!).slice(0, 80);
  const idea = { title, story: p.text, minutes: p.kind === 'short' ? Math.min(p.minutes, 0.95) : p.minutes, own: true };
  const slot = start ? (p.at ?? (await freeSlot(channelId, p.kind))) : null;
  const [row] = await db()<
    { id: number }[]
  >`insert into items (channel_id, kind, status, title, idea, approved, planned_for)
    values (${channelId}, ${p.kind}, ${start ? 'making' : 'needs_you'}, ${title}, ${json(idea)}, ${start}, ${slot}) returning id`;
  if (start) await enqueue('pack', 'penn', channelId, { itemId: row!.id });
  return row!.id;
}
export async function ownIdea(form: { text: string; kind: 'long' | 'short'; minutes: number; at?: string }) {
  return guarded(async () => {
    const p = z
      .object({
        text: text(3000, 10, 'The idea'),
        kind: z.enum(['long', 'short']),
        minutes: z.coerce.number().min(0.4).max(15),
        at: z.iso.datetime().optional(),
      })
      .parse(form);
    await addIdea(await channel(), p, true);
  });
}
export async function plan(id: number, when: string) {
  return guarded(async () => {
    const at = when ? new Date(when) : null;
    if (at && Number.isNaN(at.getTime())) throw new UserError('That date does not look right.');
    await db()`update items set planned_for = ${at}, updated_at = now() where id = ${number.parse(id)} and channel_id = ${await channel()} and status in ('making', 'ready')`;
  });
}
export async function setStep(id: number, step: StepId, done: boolean) {
  return guarded(async () => {
    const s = z.enum(STEP_IDS as [StepId]).parse(step);
    const change = done ? db()`steps || ${json({ [s]: new Date().toISOString() })}` : db()`steps - ${s}::text`;
    await db()`update items set steps = ${change}, updated_at = now() where id = ${number.parse(id)} and channel_id = ${await channel()} and status = 'ready'`;
  });
}
export async function setVoiceLength(id: number, length: string) {
  return guarded(async () => {
    const seconds = length.trim() ? readClock(length) : null;
    if (length.trim() && (!seconds || seconds < 5 || seconds > 7200))
      throw new UserError('Write the length as minutes and seconds, like 5:42.');
    await db()`update items set voice_seconds = ${seconds}, updated_at = now() where id = ${number.parse(id)} and channel_id = ${await channel()} and status = 'ready'`;
    return seconds ? 'Shots and captions now fit your voiceover' : 'Back to the estimated timing';
  });
}
export async function chooseTitle(id: number, title: string) {
  return guarded(async () => {
    await db()`update items set title = ${text(100, 1, 'The title').parse(title)}, updated_at = now() where id = ${number.parse(id)} and channel_id = ${await channel()} and status = 'ready'`;
  });
}
export async function restoreVersion(id: number, versionId: number) {
  return guarded(async () => {
    const itemId = number.parse(id);
    const [v] = await db()<{ pack: VideoPack; current: VideoPack }[]>`
      select v.pack, i.pack as current from versions v join items i on i.id = v.item_id where v.id = ${number.parse(versionId)} and i.id = ${itemId} and i.channel_id = ${await channel()} and i.status = 'ready'`;
    if (!v) throw new UserError('That version is no longer there.');
    await db().begin(async (tx) => {
      await tx`insert into versions (item_id, pack, note) values (${itemId}, ${json(v.current)}, 'Replaced by an earlier version')`;
      await tx`delete from versions where id = ${versionId}`;
      await tx`update items set pack = ${json(v.pack)}, voice_seconds = null, updated_at = now() where id = ${itemId}`;
    });
    return 'Earlier version restored';
  });
}
async function filesOf(id: number) {
  const channelId = await channel();
  const [i] = await db()<
    { kind: Moved['kind']; title: string; pack: VideoPack | null; voice_seconds: number | null }[]
  >`select kind, title, pack, voice_seconds from items where id = ${number.parse(id)} and channel_id = ${channelId}`;
  if (!i?.pack || i.kind === 'clip') throw new UserError('This video has no script yet.');
  return {
    name: safeName(i.title),
    files: productionFiles({
      channel: voiceOf(await loadChannel(channelId)),
      kind: i.kind,
      title: i.title,
      pack: i.pack,
      voiceSeconds: i.voice_seconds,
    }),
  };
}
export async function sendToPc(id: number) {
  return guarded(async () => {
    const { name, files } = await filesOf(id);
    const { path } = await onPc(
      'folder',
      { name, files: Object.entries(files).map(([n, t]) => ({ name: n, text: t })) },
      2,
      async () => {},
    );
    return `Saved on your PC in ${path}`;
  });
}
export async function markUploaded(id: number, link: string) {
  return guarded(async () => {
    const videoId = /(?:v=|youtu\.be\/|shorts\/|video\/)([\w-]{11})/.exec(link)?.[1] ?? null;
    if (link.trim() && !videoId) throw new UserError('That is not a YouTube video link.');
    const it = await moveItem(number.parse(id), ['ready'], { status: 'done', videoId });
    await db()`delete from previews where item_id = ${it.id}`;
  });
}

// ---- research and comments

export async function watchChannel(input: string) {
  return guarded(async () => {
    const id = await channel();
    const c = await findChannel(id, text(200, 2, 'The name').parse(input));
    if (c.id === id) throw new UserError('That is your own channel.');
    await db()`insert into rivals (channel_id, id, title, subs) values (${id}, ${c.id}, ${c.title}, ${c.subs}) on conflict (channel_id, id) do update set title = excluded.title, subs = excluded.subs`;
    return `Watching ${c.title}`;
  });
}
export async function unwatchChannel(rivalId: string) {
  return guarded(
    async () => void (await db()`delete from rivals where channel_id = ${await channel()} and id = ${rivalId}`),
  );
}
export async function commentDone(id: string) {
  return guarded(
    async () => void (await db()`update comments set done = true where channel_id = ${await channel()} and id = ${id}`),
  );
}

// ---- memory

export async function teach(rule: string) {
  return guarded(
    async () =>
      void (await remember(await channel(), {
        kind: 'rule',
        text: text(400, 3, 'The rule').parse(rule),
        pinned: true,
        evidence: [{ type: 'you', id: '', note: 'You wrote this' }],
      })),
  );
}
export async function editMemory(id: number, words: string) {
  return guarded(async () => {
    const [m] = await db()<
      { kind: MemoryKind }[]
    >`select kind from memories where id = ${number.parse(id)} and channel_id = ${await channel()} and active`;
    if (!m || !canEdit(m.kind)) throw new UserError('This one cannot be edited.');
    // Your own words are certain, and the old vector no longer describes them.
    await db()`update memories set text = ${text(1000, 3, 'The memory').parse(words)}, strength = 1, confirmed_at = now(), vector = null, vector_model = null where id = ${id}`;
  });
}
export async function pinMemory(id: number, on: boolean) {
  return guarded(
    async () =>
      void (await db()`update memories set pinned = ${Boolean(on)}, confirmed_at = now() where id = ${number.parse(id)} and channel_id = ${await channel()} and active`),
  );
}
export async function forgetMemory(id: number) {
  return guarded(
    async () =>
      void (await db()`delete from memories where id = ${number.parse(id)} and channel_id = ${await channel()}`),
  );
}
export async function undoMemoryChange(id: number) {
  return guarded(async () => undoChange(await channel(), number.parse(id)));
}

// ---- talking with the crew

export async function ask(question: string) {
  return guarded(async () => {
    const q = text(1000, 2, 'The question').parse(question);
    const c = await loadChannel(await channel());
    const [videos, found, before, items] = await Promise.all([
      mine(c.id),
      finds(c.id, 12),
      db()<
        { role: 'you' | 'crew'; text: string }[]
      >`select role, text from (select * from messages where channel_id = ${c.id} order by id desc limit 8) m order by id`,
      db()<
        {
          title: string;
          kind: 'long' | 'short' | 'clip';
          status: 'needs_you' | 'making' | 'ready';
          steps: StepsDone;
          planned: Date | null;
        }[]
      >`
        select title, kind, status, steps, planned_for as planned from items where channel_id = ${c.id} and status in ('needs_you', 'making', 'ready') order by planned_for nulls last limit 25`,
    ]);
    const intro = await about(c, q);
    const pipeline =
      items
        .map(
          (i) =>
            `- "${i.title}" (${i.kind}), stage: ${STAGES[stageOf(i)].name}${i.planned ? `, planned for ${i.planned.toISOString().slice(0, 10)}` : ''}`,
        )
        .join('\n') || '- nothing yet';
    const { value } = await think(
      askPrompt({ about: intro.text, mine: videos, finds: found, pipeline, before: [...before], question: q }),
      Answer,
      silent,
    );
    // Only what was really in front of the crew counts as a source.
    const seen = `${intro.text}\n${videos}\n${found}`;
    const sources = [...new Set(value.sources.map((s) => s.replace(/[[\]\s]/g, '')))].filter(
      (s) => s.length > 1 && seen.includes(`[${s}]`),
    );
    await db()`insert into messages (channel_id, role, text) values (${c.id}, 'you', ${q})`;
    await db()`insert into messages (channel_id, role, text, sources, offer) values (${c.id}, 'crew', ${value.answer}, ${json(sources)}, ${json(value.offer)})`;
  });
}
export async function takeOffer(messageId: number) {
  return guarded(async () => {
    const channelId = await channel();
    const [m] = await db()<{ offer: Answer['offer'] }[]>`
      update messages set offer = null from (select id, offer from messages where id = ${number.parse(messageId)} and channel_id = ${channelId} for update) old
      where messages.id = old.id and old.offer is not null returning old.offer`;
    if (!m?.offer) throw new UserError('That was already done.');
    if (m.offer.do === 'remember') {
      await remember(channelId, {
        kind: 'rule',
        text: m.offer.text.slice(0, 400),
        pinned: true,
        evidence: [{ type: 'you', id: '', note: 'You agreed to this in a conversation' }],
      });
      return 'Added to your rules';
    }
    await addIdea(
      channelId,
      { text: m.offer.text, title: m.offer.title, kind: m.offer.kind, minutes: m.offer.kind === 'short' ? 0.8 : 6 },
      false,
    );
    return 'Added to your ideas';
  });
}
export async function clearMessages() {
  return guarded(async () => void (await db()`delete from messages where channel_id = ${await channel()}`));
}

// ---- settings

const PRESET_NAMES = ['horror', 'mythology', 'other'] as const;
/** The shortest way in: a handle is enough to read everything public about a channel. */
export async function startChannel(form: { handle: string; kind: (typeof PRESET_NAMES)[number] }) {
  return guarded(async () => {
    const { PRESETS } = await import('../ui/desk/presets.ts');
    const kind = z.enum(PRESET_NAMES).parse(form.kind);
    const c = await findPublic(text(200, 2, 'The handle').parse(form.handle));
    const profile: Partial<Profile> = kind === 'other' ? {} : PRESETS[kind].profile;
    await db()`insert into channels (id, title, thumb, profile) values (${c.id}, ${c.title}, ${c.thumb}, ${json(profile)}) on conflict (id) do update set title = excluded.title, thumb = excluded.thumb`;
    await savePreferences({ current: c.id });
    await enqueue('sync', 'ledger', c.id);
    return `Reading ${c.title}`;
  });
}
export async function saveKeys(form: Record<string, string>) {
  return guarded(async () => {
    for (const k of SECRET_KEYS) {
      const v = form[k]?.trim();
      if (v) await saveSecret(k, v.slice(0, 500));
    }
    forgetModels();
    return 'Saved';
  });
}
export async function testGemini() {
  return guarded(async () => {
    const { write, embed } = await models(true);
    await gemini('Reply with {"ok": true}');
    return `Gemini works. Writing with ${write[0]}${embed ? ', remembering by meaning' : ''}`;
  });
}
export async function connectChannel() {
  return guarded(async () => {
    const { url, pending } = await beginConnect();
    (await cookies()).set('nightcrew_connect', pending, {
      httpOnly: true,
      secure: env().PUBLIC_URL.startsWith('https'),
      sameSite: 'lax',
      maxAge: 900,
      path: '/api/youtube',
    });
    return { ok: true, url };
  });
}
export async function switchChannel(id: string) {
  return guarded(async () => savePreferences({ current: z.string().max(40).parse(id) }));
}
export async function removeChannel(id: string) {
  return guarded(async () => void (await db()`delete from channels where id = ${id}`));
}
const saveInProfile = async (change: Partial<Profile>) =>
  void (await db()`update channels set profile = profile || ${json(change)} where id = ${await channel()}`);
const ProfileForm = z.object({
  niche: text(200, 3, 'The niche'),
  keywords: text(300),
  rules: text(3000),
  style: text(300),
  voice: text(300),
  language: z.enum(['Hindi', 'Hinglish', 'English']),
  region: z.string().regex(/^[A-Z]{2}$/, 'Use a two letter country code, like IN.'),
  mix: z.enum(['both', 'long', 'short']),
  watch: z.coerce.number().int().min(0).max(10),
});
export async function saveProfile(form: z.input<typeof ProfileForm>) {
  return guarded(async () => {
    await saveInProfile(ProfileForm.parse(form));
    return 'Saved';
  });
}
const Days = z.array(z.number().int().min(0).max(6)).max(7);
const Time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use a time like 07:00.');
export async function saveCadence(form: Cadence) {
  return guarded(async () => {
    const cadence = z
      .object({ long: z.object({ days: Days, time: Time }), short: z.object({ days: Days, time: Time }) })
      .parse(form ?? DEFAULT_CADENCE);
    await saveInProfile({ cadence });
    return 'Schedule saved';
  });
}
export async function saveSkills(ids: string[]) {
  return guarded(async () => {
    const known = new Set(AGENTS.map((a) => a.id));
    await saveInProfile({
      skills: z
        .array(z.string())
        .max(60)
        .parse(ids)
        .filter((i) => known.has(i)),
    });
    return 'Saved';
  });
}
export async function setAutopilot(on: boolean) {
  return guarded(async () => {
    if (on && (await approvalsInARow(await channel())) < APPROVALS_NEEDED)
      throw new UserError(`Autopilot opens after ${APPROVALS_NEEDED} approvals in a row.`);
    await saveInProfile({ autopilot: Boolean(on) });
  });
}
export async function saveShift(form: {
  dailyOn: boolean;
  dailyHour: number;
  timeZone: string;
  brain: 'auto' | 'gemini';
}) {
  return guarded(async () => {
    const zone = z
      .string()
      .refine((v) => Intl.supportedValuesOf('timeZone').includes(v) || v === 'Asia/Kolkata', 'Unknown time zone.');
    await savePreferences(
      z
        .object({
          dailyOn: z.boolean(),
          dailyHour: z.coerce.number().int().min(0).max(23),
          timeZone: zone,
          brain: z.enum(['auto', 'gemini']),
        })
        .parse(form),
    );
    return 'Saved';
  });
}
export async function pairingCode() {
  return guarded(async () => ({ ok: true, code: await newPairingCode() }));
}
export async function unpair(id: number) {
  return guarded(async () => void (await db()`delete from companions where id = ${number.parse(id)}`));
}
export async function signOut() {
  await leave();
}
