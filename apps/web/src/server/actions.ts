'use server';

import { Answer, askPrompt, type CrewId } from '@nightcrew/core';
import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';
import { z } from 'zod';
import { newPairingCode } from './companion.ts';
import { about, finds, loadChannel, mine } from './crew/context.ts';
import { approvalsInARow } from './crew/index.ts';
import { db, json } from './db.ts';
import { env } from './env.ts';
import { messageOf, UserError } from './errors.ts';
import { gemini, currentModel } from './gemini.ts';
import { isOwner, leave } from './owner.ts';
import { enqueue } from './queue.ts';
import { saveSecret, savePreferences, SECRET_KEYS } from './settings.ts';
import { think } from './think.ts';
import { APPROVALS_NEEDED } from './types.ts';
import { currentChannelId } from './workspace.ts';
import { beginConnect, findChannel } from './youtube.ts';

export interface Outcome { ok: boolean; message?: string; url?: string; code?: string; answer?: string }

/** Every action goes through here: owner only, problems come back as readable text, pages refresh. */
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
  if (!id) throw new UserError('Connect a YouTube channel in Settings first.');
  return id;
}
const text = (max: number, min = 0, what = 'This') => z.string().trim().min(min, `${what} is too short.`).max(max, `${what} is too long.`);
const itemId = z.coerce.number().int().positive();

/** Moves an item only from the states where the move makes sense, so double clicks do nothing twice. */
async function moveItem(id: number, from: string[], change: { status: string; approved?: boolean; reason?: string; videoId?: string | null }) {
  const [it] = await db()<{ id: number; title: string; kind: string }[]>`
    update items set status = ${change.status}, approved = approved or ${change.approved ?? false}, reason = coalesce(${change.reason ?? null}, reason),
      video_id = coalesce(${change.videoId ?? null}, video_id), error = null, updated_at = now()
    where id = ${id} and channel_id = ${await channel()} and status = any(${from}) returning id, title, kind`;
  if (!it) throw new UserError('That has already moved on. The board is up to date now.');
  return it;
}
async function learn(channelId: string, lesson: string, source: 'you' | 'change' | 'rejection') {
  await db()`insert into lessons (channel_id, text, source) values (${channelId}, ${lesson.slice(0, 400)}, ${source}) on conflict do nothing`;
}

// ---- running the crew

const RUN = { daily: 'ledger', sync: 'ledger', research: 'scout', replies: 'echo' } as const satisfies Record<string, CrewId>;
export async function runCrew(kind: keyof typeof RUN) {
  return guarded(async () => {
    const k = z.enum(['daily', 'sync', 'research', 'replies']).parse(kind);
    await enqueue(k, RUN[k], await channel());
  });
}
export async function explainVideo(videoId: string) {
  return guarded(async () => enqueue('explain', 'ledger', await channel(), { videoId: z.string().max(20).parse(videoId) }));
}
export async function cutShorts(form: { file: string; count: number; frame: 'blur' | 'crop' }) {
  return guarded(async () => {
    const p = z.object({ file: z.string().min(1).max(300), count: z.coerce.number().int().min(1).max(8), frame: z.enum(['blur', 'crop']) }).parse(form);
    await enqueue('clips', 'splice', await channel(), p);
  });
}

// ---- the board

export async function approve(id: number) {
  return guarded(async () => {
    const it = await moveItem(itemId.parse(id), ['needs_you'], { status: 'making', approved: true });
    if (it.kind === 'clip') await db()`update items set status = 'ready' where id = ${it.id}`;
    else await enqueue('pack', 'penn', await channel(), { itemId: it.id });
  });
}
export async function reject(id: number, reason: string) {
  return guarded(async () => {
    const why = text(300).parse(reason);
    const it = await moveItem(itemId.parse(id), ['needs_you', 'ready'], { status: 'rejected', reason: why });
    await db()`delete from previews where item_id = ${it.id}`;
    if (why) await learn(await channel(), `Did not like “${it.title}”: ${why}`, 'rejection');
  });
}
export async function requestChange(id: number, note: string) {
  return guarded(async () => {
    const change = text(2000, 3, 'The change').parse(note);
    const it = await moveItem(itemId.parse(id), ['ready'], { status: 'making' });
    await learn(await channel(), `Asked to change “${it.title}”: ${change}`, 'change');
    await enqueue('pack', 'penn', await channel(), { itemId: it.id, note: change });
  });
}
export async function ownIdea(form: { text: string; kind: 'long' | 'short'; minutes: number }) {
  return guarded(async () => {
    const p = z.object({ text: text(3000, 10, 'The idea'), kind: z.enum(['long', 'short']), minutes: z.coerce.number().min(0.4).max(15) }).parse(form);
    const id = await channel();
    const title = p.text.split(/\r?\n/)[0]!.slice(0, 80);
    const idea = { title, story: p.text, minutes: p.kind === 'short' ? Math.min(p.minutes, 0.95) : p.minutes, own: true };
    const [row] = await db()<{ id: number }[]>`insert into items (channel_id, kind, status, title, idea, approved) values (${id}, ${p.kind}, 'making', ${title}, ${json(idea)}, true) returning id`;
    await enqueue('pack', 'penn', id, { itemId: row!.id });
  });
}
export async function plan(id: number, when: string) {
  return guarded(async () => {
    const at = when ? new Date(when) : null;
    if (at && Number.isNaN(at.getTime())) throw new UserError('That date does not look right.');
    await db()`update items set planned_for = ${at} where id = ${itemId.parse(id)} and channel_id = ${await channel()} and status = 'ready'`;
  });
}
export async function markUploaded(id: number, link: string) {
  return guarded(async () => {
    const videoId = /(?:v=|youtu\.be\/|shorts\/|video\/)([\w-]{11})/.exec(link)?.[1] ?? null;
    if (link.trim() && !videoId) throw new UserError('That is not a YouTube video link.');
    const it = await moveItem(itemId.parse(id), ['ready'], { status: 'done', videoId });
    await db()`delete from previews where item_id = ${it.id}`;
  });
}

// ---- research, memory, comments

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
  return guarded(async () => void (await db()`delete from rivals where channel_id = ${await channel()} and id = ${rivalId}`));
}
export async function teach(lesson: string) {
  return guarded(async () => learn(await channel(), text(400, 3, 'The note').parse(lesson), 'you'));
}
export async function forget(id: number) {
  return guarded(async () => void (await db()`delete from lessons where channel_id = ${await channel()} and id = ${itemId.parse(id)}`));
}
export async function commentDone(id: string) {
  return guarded(async () => void (await db()`update comments set done = true where channel_id = ${await channel()} and id = ${id}`));
}
export async function ask(question: string) {
  return guarded(async () => {
    const q = text(1000, 3, 'The question').parse(question);
    const c = await loadChannel(await channel());
    const quiet = Object.assign(async () => {}, { beat: async () => {} });
    const { value } = await think(askPrompt(await about(c), await mine(c.id), await finds(c.id, 12), q), Answer, quiet);
    return { ok: true, answer: value.answer };
  });
}

// ---- settings

export async function saveKeys(form: Record<string, string>) {
  return guarded(async () => {
    for (const k of SECRET_KEYS) {
      const v = form[k]?.trim();
      if (v) await saveSecret(k, v.slice(0, 500));
    }
    return 'Saved';
  });
}
export async function testGemini() {
  return guarded(async () => {
    const model = await currentModel(true);
    await gemini('Reply with {"ok": true}');
    return `Gemini works (${model})`;
  });
}
export async function connectChannel() {
  return guarded(async () => {
    const { url, pending } = await beginConnect();
    (await cookies()).set('nightcrew_connect', pending, { httpOnly: true, secure: env().PUBLIC_URL.startsWith('https'), sameSite: 'lax', maxAge: 900, path: '/api/youtube' });
    return { ok: true, url };
  });
}
export async function switchChannel(id: string) {
  return guarded(async () => savePreferences({ current: z.string().max(40).parse(id) }));
}
export async function removeChannel(id: string) {
  return guarded(async () => void (await db()`delete from channels where id = ${id}`));
}
const ProfileForm = z.object({
  niche: text(200), keywords: text(300), rules: text(3000), style: text(300), voice: text(300),
  language: z.enum(['Hindi', 'Hinglish', 'English']), region: z.string().regex(/^[A-Z]{2}$/, 'Use a two letter country code, like IN.'),
  mix: z.enum(['both', 'long', 'short']), watch: z.coerce.number().int().min(0).max(10),
});
export async function saveProfile(form: z.input<typeof ProfileForm>) {
  return guarded(async () => {
    await db()`update channels set profile = profile || ${json(ProfileForm.parse(form))} where id = ${await channel()}`;
    return 'Saved';
  });
}
export async function setAutopilot(on: boolean) {
  return guarded(async () => {
    const id = await channel();
    if (on && (await approvalsInARow(id)) < APPROVALS_NEEDED) throw new UserError(`Autopilot opens after ${APPROVALS_NEEDED} approvals in a row.`);
    await db()`update channels set profile = profile || ${json({ autopilot: Boolean(on) })} where id = ${id}`;
  });
}
export async function saveShift(form: { dailyOn: boolean; dailyHour: number; timeZone: string; brain: 'auto' | 'gemini' }) {
  return guarded(async () => {
    const zone = z.string().refine((z) => Intl.supportedValuesOf('timeZone').includes(z) || z === 'Asia/Kolkata', 'Unknown time zone.');
    await savePreferences(z.object({ dailyOn: z.boolean(), dailyHour: z.coerce.number().int().min(0).max(23), timeZone: zone, brain: z.enum(['auto', 'gemini']) }).parse(form));
    return 'Saved';
  });
}
export async function pairingCode() {
  return guarded(async () => ({ ok: true, code: await newPairingCode() }));
}
export async function unpair(id: number) {
  return guarded(async () => void (await db()`delete from companions where id = ${itemId.parse(id)}`));
}
export async function signOut() {
  await leave();
}
