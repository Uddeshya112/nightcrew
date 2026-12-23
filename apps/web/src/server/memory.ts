import {
  type Closest,
  closest,
  describeRecord,
  type Evidence,
  fadedAway,
  type Known,
  MEMORY_KINDS,
  type Memory,
  type MemoryChange,
  type MemoryEvent,
  type MemoryKind,
  MemoryReview,
  memoryReviewPrompt,
  planReview,
  REVIEWED_KINDS,
  recall,
  sameAs,
  strengthNow,
  stronger,
  type TrackRecord,
  trackRecord,
  withoutStoryOf,
} from '@nightcrew/core';
import type postgres from 'postgres';
import { db, json } from './db.ts';
import { UserError } from './errors.ts';
import { embed } from './gemini.ts';
import type { Step } from './queue.ts';
import { think } from './think.ts';

/**
 * Where the crew's memory lives. What a memory is worth, which ones a task needs and what the nightly review
 * may change is decided in `@nightcrew/core`; this file only reads and writes.
 */
type Row = Omit<Memory, 'confirmedAt' | 'usedAt' | 'createdAt'> & {
  confirmedAt: Date;
  usedAt: Date | null;
  createdAt: Date;
};
const plain = (r: Row): Memory => ({
  ...r,
  confirmedAt: r.confirmedAt.toISOString(),
  usedAt: r.usedAt?.toISOString() ?? null,
  createdAt: r.createdAt.toISOString(),
});
type Sql = postgres.Sql<{ bigint: number }> | postgres.TransactionSql<{ bigint: number }>;

export async function loadMemories(channelId: string, withVectors = false): Promise<Memory[]> {
  const sql = db();
  const rows = await sql<Row[]>`
    select id, kind, text, strength, confirmed_at as "confirmedAt", pinned, evidence, uses, used_at as "usedAt", created_at as "createdAt" ${withVectors ? sql`, vector` : sql``}
    from memories where channel_id = ${channelId} and active order by id desc`;
  return rows.map(plain);
}

/** Every memory gets its vector once. A new model means starting over, because the numbers do not mix. */
async function fillVectors(channelId: string): Promise<void> {
  const rows = await db()<
    { id: number; text: string }[]
  >`select id, text from memories where channel_id = ${channelId} and active and vector is null order by id desc limit 200`;
  const v = await embed(rows.map((r) => r.text));
  if (!v) return;
  await db()`update memories set vector = null, vector_model = null where channel_id = ${channelId} and vector_model is not null and vector_model <> ${v.model}`;
  for (const [i, r] of rows.entries())
    await db()`update memories set vector = ${v.of[i]!}, vector_model = ${v.model} where id = ${r.id}`;
}

/** What the crew should have in mind for this task. */
export async function recallFor(channelId: string, task: string, exceptItem?: number, limit = 14): Promise<Memory[]> {
  const memories = withoutStoryOf(await loadMemories(channelId, true), exceptItem);
  if (memories.length <= limit) return memories;
  const vector = memories.some((m) => m.vector) ? (await embed([task]))?.of[0] : null;
  return recall(memories, task, { vector, limit }).map((r) => r.memory);
}

/** Keeps the numbers a reply cites, but only those that were really there, and counts the use. */
export async function markUsed(channelId: string, cited: string[], given: Memory[]): Promise<number[]> {
  const known = new Set(given.map((m) => m.id));
  const ids = [
    ...new Set(cited.map((c) => Number(/^\[?m?(\d+)\]?$/i.exec(c.trim())?.[1])).filter((n) => known.has(n))),
  ];
  if (ids.length)
    await db()`update memories set uses = uses + 1, used_at = now() where channel_id = ${channelId} and id = any(${ids})`;
  return ids;
}

export interface NewMemory {
  kind: MemoryKind;
  text: string;
  evidence: Evidence[];
  strength?: number;
  pinned?: boolean;
}
/** Learns something at once. Hearing the same thing again makes it firmer instead of longer. */
export async function remember(channelId: string, m: NewMemory): Promise<number> {
  const text = m.text.replace(/\s+/g, ' ').trim().slice(0, 1200);
  const same = sameAs(
    text,
    (await loadMemories(channelId)).filter((x) => x.kind === m.kind),
  );
  if (same && m.kind !== 'story') {
    await db()`update memories set strength = ${stronger(strengthNow(same))}, confirmed_at = now(), pinned = pinned or ${m.pinned ?? false}, evidence = ${json([...same.evidence, ...m.evidence].slice(-12))} where id = ${same.id}`;
    return same.id;
  }
  const [row] = await db()<{ id: number }[]>`insert into memories (channel_id, kind, text, strength, pinned, evidence)
    values (${channelId}, ${m.kind}, ${text}, ${m.strength ?? (m.kind === 'rule' || m.kind === 'story' ? 1 : 0.6)}, ${m.pinned ?? false}, ${json(m.evidence)})
    on conflict (channel_id, kind, md5(text)) where active do update set confirmed_at = now() returning id`;
  return row!.id;
}

/** Notes something that happened, for the nightly review to think about. */
export async function happened(channelId: string, text: string, evidence: Evidence): Promise<void> {
  await db()`insert into memory_events (channel_id, text, evidence) values (${channelId}, ${text.replace(/\s+/g, ' ').slice(0, 700)}, ${json(evidence)}) on conflict (channel_id, text) do nothing`;
}

/** A finished script becomes a story told. Rewriting the script replaces it. */
export async function rememberStory(
  channelId: string,
  item: { type: 'item' | 'video'; id: string; title: string },
  story: string,
): Promise<void> {
  await forgetStory(channelId, item.type, item.id);
  if (story.trim())
    await remember(channelId, {
      kind: 'story',
      text: `“${item.title}”: ${story}`,
      evidence: [{ type: item.type, id: item.id, note: item.title }],
    });
}
export async function forgetStory(channelId: string, type: 'item' | 'video', id: string): Promise<void> {
  await db()`delete from memories where channel_id = ${channelId} and kind = 'story' and evidence @> ${json([{ type, id }])}`;
}

/** Compares a story with everything already told here and everything studied elsewhere. */
export async function noveltyOf(channelId: string, story: string, exceptItem?: number): Promise<Closest | null> {
  const stories = withoutStoryOf(await loadMemories(channelId, true), exceptItem).filter((m) => m.kind === 'story');
  const finds = await db()<
    { id: string; title: string; notes: { hook?: string; avoid?: string } | null }[]
  >`select id, title, notes from finds where channel_id = ${channelId} order by (notes is not null) desc, at desc limit 150`;
  const known: Known[] = [
    ...stories.map(
      (m): Known => ({
        id: m.evidence[0]?.id ?? '',
        type: m.evidence[0]?.type ?? 'item',
        label: m.evidence[0]?.note || m.text.slice(0, 60),
        text: m.text,
        vector: m.vector,
      }),
    ),
    ...finds.map(
      (f): Known => ({
        id: f.id,
        type: 'find',
        label: f.title,
        text: [f.title, f.notes?.hook, f.notes?.avoid].filter(Boolean).join('. '),
      }),
    ),
  ];
  const vector = stories.some((s) => s.vector) ? (await embed([story]))?.of[0] : null;
  return closest(story, known, vector);
}

export async function record(channelId: string): Promise<TrackRecord> {
  const rows = await db()<
    Parameters<typeof trackRecord>[0]
  >`select forecast, outcome from items where channel_id = ${channelId} and outcome is not null and forecast is not null`;
  return trackRecord(rows);
}

// ---- the nightly review

const COLUMNS = ['id', 'strength', 'confirmed_at', 'evidence', 'active'] as const;
async function snapshot(tx: Sql, ids: number[]): Promise<unknown[]> {
  return ids.length
    ? [...(await tx`select id, strength, confirmed_at, evidence, active from memories where id = any(${ids})`)]
    : [];
}

async function apply(channelId: string, changes: MemoryChange[], memories: Memory[]): Promise<void> {
  const textOf = new Map(memories.map((m) => [m.id, m.text]));
  await db().begin(async (tx) => {
    const insert = async (m: { kind: MemoryKind; text: string; strength: number; evidence: Evidence[] }) =>
      (
        await tx<
          { id: number }[]
        >`insert into memories (channel_id, kind, text, strength, evidence) values (${channelId}, ${m.kind}, ${m.text}, ${m.strength}, ${json(m.evidence)})
        on conflict (channel_id, kind, md5(text)) where active do update set confirmed_at = now() returning id`
      )[0]!.id;
    for (const c of changes) {
      const ids = 'ids' in c ? c.ids : 'id' in c ? [c.id] : [];
      const before = await snapshot(tx, ids);
      let id: number;
      let text: string;
      if (c.action === 'add') {
        [id, text] = [await insert(c), c.text];
      } else if (c.action === 'merge') {
        await tx`update memories set active = false where id = any(${c.ids})`;
        [id, text] = [await insert(c), c.text];
      } else {
        [id, text] = [c.id, textOf.get(c.id) ?? ''];
        if (c.action === 'retire') await tx`update memories set active = false where id = ${id}`;
        else
          await tx`update memories set strength = ${c.strength}, evidence = ${json(c.evidence)}, confirmed_at = now() where id = ${id}`;
      }
      await tx`insert into memory_changes (channel_id, action, memory_id, before, text, why) values (${channelId}, ${c.action}, ${id}, ${json(before)}, ${text}, ${c.why})`;
    }
  });
}

/** Thinks over what happened since last time, tidies the memory and lets go of what nothing has confirmed for long. */
export async function reviewMemory(channel: { id: string; title: string }, step: Step): Promise<number> {
  const now = Date.now();
  const all = await loadMemories(channel.id);
  const faded: MemoryChange[] = all
    .filter((m) => fadedAway(m, now))
    .map((m) => ({
      action: 'retire',
      id: m.id,
      why: `Nothing has confirmed this for over ${Math.round(MEMORY_KINDS[m.kind].halfLife)} days`,
    }));
  if (faded.length) await apply(channel.id, faded, all);

  const rows = await db()<
    { id: number; text: string; evidence: Evidence }[]
  >`select id, text, evidence from memory_events where channel_id = ${channel.id} and not reviewed order by id limit 60`;
  let changes: MemoryChange[] = [];
  if (rows.length) {
    await step(`Thinking over ${rows.length} ${rows.length === 1 ? 'thing' : 'things'} that happened`);
    const gone = new Set(faded.map((f) => (f.action === 'retire' ? f.id : 0)));
    const memories = all.filter((m) => !gone.has(m.id));
    const events: MemoryEvent[] = rows.map((r) => ({ id: `e${r.id}`, text: r.text, evidence: r.evidence }));
    const { value } = await think(
      memoryReviewPrompt({
        channel: channel.title,
        memories: memories.filter((m) => m.kind !== 'story'),
        events,
        record: describeRecord(await record(channel.id)),
        today: new Date(now).toISOString().slice(0, 10),
      }),
      MemoryReview,
      step,
    );
    changes = planReview(value, memories, events, now);
    if (changes.length) await apply(channel.id, changes, memories);
    await db()`update memory_events set reviewed = true where id = any(${rows.map((r) => r.id)})`;
  }
  await fillVectors(channel.id);
  const n = changes.length + faded.length;
  await step(n ? `Made ${n} ${n === 1 ? 'change' : 'changes'} to the memory` : 'Nothing new to learn tonight');
  return n;
}

/** Puts a change of the nightly review back the way it was. */
export async function undoChange(channelId: string, changeId: number): Promise<void> {
  await db().begin(async (tx) => {
    const [c] = await tx<
      {
        action: MemoryChange['action'];
        memory_id: number | null;
        before: Record<(typeof COLUMNS)[number], unknown>[];
      }[]
    >`
      update memory_changes set undone = true where id = ${changeId} and channel_id = ${channelId} and not undone returning action, memory_id, before`;
    if (!c) throw new UserError('That change was already undone.');
    if (c.action === 'add' || c.action === 'merge')
      await tx`update memories set active = false where id = ${c.memory_id}`;
    for (const b of c.before) {
      await tx`update memories set strength = ${b.strength as number}, confirmed_at = ${b.confirmed_at as string}, evidence = ${json(b.evidence)}, active = ${b.active as boolean} where id = ${b.id as number} and channel_id = ${channelId}`;
    }
  });
}

export const canEdit = (kind: MemoryKind) =>
  kind === 'rule' || (REVIEWED_KINDS as readonly MemoryKind[]).includes(kind);
