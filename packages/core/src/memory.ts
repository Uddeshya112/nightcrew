import { z } from 'zod';
import { ageInDays } from './format.ts';

/**
 * The crew's memory as plain functions: what a memory is, how strongly it still holds, which ones
 * matter for the task at hand, and which changes the nightly review is allowed to make.
 *
 * A memory loses half its strength every `halfLife` days unless something confirms it again.
 */
export const MEMORY_KINDS = {
  rule: {
    name: 'Rules',
    one: 'Rule',
    halfLife: Number.POSITIVE_INFINITY,
    about: 'Set by you. Always followed, never changed by the crew.',
  },
  taste: {
    name: 'Your taste',
    one: 'Your taste',
    halfLife: 120,
    about: 'Learned from what you approve, change and turn down.',
  },
  insight: { name: 'What works', one: 'What works', halfLife: 90, about: 'Learned from how your own videos did.' },
  audience: {
    name: 'Your viewers',
    one: 'Your viewers',
    halfLife: 60,
    about: 'What people ask for and react to in comments.',
  },
  story: {
    name: 'Stories told',
    one: 'Story told',
    halfLife: Number.POSITIVE_INFINITY,
    about: 'What you already made, so nothing repeats.',
  },
} as const;
export type MemoryKind = keyof typeof MEMORY_KINDS;
export const MEMORY_KIND_IDS = Object.keys(MEMORY_KINDS) as MemoryKind[];
/** Only the owner writes rules, and stories come from finished scripts. The nightly review handles the rest. */
export const REVIEWED_KINDS = ['taste', 'insight', 'audience'] as const satisfies readonly MemoryKind[];

export interface Evidence {
  type: 'item' | 'video' | 'find' | 'comment' | 'you';
  id: string;
  note: string;
}
export interface Memory {
  id: number;
  kind: MemoryKind;
  text: string;
  /** Between 0 and 1, as it was when last confirmed. */
  strength: number;
  confirmedAt: string;
  pinned: boolean;
  evidence: Evidence[];
  uses: number;
  usedAt: string | null;
  createdAt: string;
  vector?: number[] | null;
}

// ---- strength

const lasting = (m: Pick<Memory, 'kind' | 'pinned'>) =>
  m.pinned || MEMORY_KINDS[m.kind].halfLife === Number.POSITIVE_INFINITY;

export function strengthNow(m: Pick<Memory, 'kind' | 'pinned' | 'strength' | 'confirmedAt'>, now = Date.now()): number {
  if (lasting(m)) return m.strength;
  return m.strength * 0.5 ** (Math.max(0, ageInDays(m.confirmedAt, now)) / MEMORY_KINDS[m.kind].halfLife);
}
export type Hold = 'strong' | 'steady' | 'fading';
export function holdOf(m: Parameters<typeof strengthNow>[0], now = Date.now()): Hold {
  const s = strengthNow(m, now);
  return s >= 0.6 ? 'strong' : s >= 0.3 ? 'steady' : 'fading';
}
/** Each confirmation closes a third of the distance to certain, so no single event settles anything. */
export const stronger = (strength: number) => Math.min(1, strength + (1 - strength) * 0.35);
export const weaker = (strength: number) => strength * 0.55;
/** One video is a hunch. Every further source makes it firmer. */
export const startingStrength = (sources: number) => Math.min(0.8, 0.35 + 0.15 * Math.max(0, sources - 1));
export const FORGET_BELOW = 0.12;
export const fadedAway = (m: Memory, now = Date.now()) => !lasting(m) && strengthNow(m, now) < FORGET_BELOW;

// ---- likeness, without any model

/** Whole words plus their three-letter pieces, so “scare” finds “scares” and Hindi endings still match. */
function features(text: string): Map<string, number> {
  const out = new Map<string, number>();
  const add = (f: string, n: number) => out.set(f, (out.get(f) ?? 0) + n);
  for (const word of text.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? []) {
    if (word.length < 2) continue;
    add(word, 1);
    const letters = [...word];
    for (let i = 0; letters.length > 3 && i + 3 <= letters.length; i++)
      add(`~${letters.slice(i, i + 3).join('')}`, 0.4);
  }
  return out;
}

/**
 * Compares texts by the words they share, giving rare words more weight than common ones.
 * Rarity is measured on the texts themselves, which works in any language without a word list.
 */
export class Lexicon {
  private readonly rarity = new Map<string, number>();
  constructor(texts: string[]) {
    const seen = new Map<string, number>();
    for (const t of texts) for (const f of features(t).keys()) seen.set(f, (seen.get(f) ?? 0) + 1);
    for (const [f, n] of seen) this.rarity.set(f, Math.log(1 + (texts.length + 1) / n));
    this.unknown = Math.log(2 + texts.length);
  }
  private readonly unknown: number;

  private weigh(text: string): { of: Map<string, number>; size: number } {
    const of = new Map<string, number>();
    let sum = 0;
    for (const [f, n] of features(text)) {
      const w = (1 + Math.log(1 + n)) * (this.rarity.get(f) ?? this.unknown) * (f.startsWith('~') ? 0.4 : 1);
      of.set(f, w);
      sum += w * w;
    }
    return { of, size: Math.sqrt(sum) };
  }
  /** 0 for nothing in common, 1 for the same words. */
  alike(a: string, b: string): number {
    const [x, y] = [this.weigh(a), this.weigh(b)];
    if (!x.size || !y.size) return 0;
    let dot = 0;
    for (const [f, w] of x.of) dot += w * (y.of.get(f) ?? 0);
    return dot / (x.size * y.size);
  }
}

export function cosine(a: number[] | null | undefined, b: number[] | null | undefined): number | null {
  if (!a?.length || a.length !== b?.length) return null;
  let [dot, x, y] = [0, 0, 0];
  for (let i = 0; i < a.length; i++) {
    dot += a[i]! * b[i]!;
    x += a[i]! ** 2;
    y += b[i]! ** 2;
  }
  return x && y ? dot / Math.sqrt(x * y) : null;
}

/** Embedding scores bunch together at a level that depends on the model, so only their order and spread are used. */
function spread(values: (number | null)[]): (number | null)[] {
  const known = values.filter((v): v is number => v != null);
  if (!known.length) return values;
  const [low, high] = [Math.min(...known), Math.max(...known)];
  return values.map((v) => (v == null ? null : high - low < 0.02 ? 0.5 : (v - low) / (high - low)));
}

// ---- recall

export interface Recalled {
  memory: Memory;
  score: number;
  relevance: number;
}
/**
 * The memories worth reading before a task. Rules and pinned ones always come along. The rest are ranked by
 * how much they concern the task, how firmly they still hold and how recent they are, and one that says
 * nearly the same as a better one is passed over for something new.
 */
export function recall(
  memories: Memory[],
  query: string,
  options: { vector?: number[] | null; limit?: number; now?: number } = {},
): Recalled[] {
  const { vector, limit = 14, now = Date.now() } = options;
  const always = memories
    .filter((m) => m.kind === 'rule' || m.pinned)
    .map((memory) => ({ memory, score: 1, relevance: 1 }));
  const rest = memories.filter((m) => m.kind !== 'rule' && !m.pinned);
  if (!rest.length) return always;

  const words = new Lexicon(rest.map((m) => m.text));
  const byWords = rest.map((m) => words.alike(query, m.text));
  const top = Math.max(...byWords, 0.0001);
  const byMeaning = spread(rest.map((m) => cosine(vector, m.vector)));
  const scored = rest.map((memory, i): Recalled => {
    const [w, v] = [byWords[i]! / top, byMeaning[i]];
    const relevance = v == null ? (byWords[i]! > 0 ? w : 0) : 0.65 * v + 0.35 * w;
    const recent = 0.5 ** (Math.max(0, ageInDays(memory.confirmedAt, now)) / 30);
    return { memory, relevance, score: 0.6 * relevance + 0.3 * strengthNow(memory, now) + 0.1 * recent };
  });

  const picked: Recalled[] = [];
  const pool = [...scored];
  while (pool.length && picked.length < limit) {
    let best = 0;
    let bestScore = Number.NEGATIVE_INFINITY;
    pool.forEach((c, i) => {
      const repeat = Math.max(0, ...picked.map((p) => words.alike(p.memory.text, c.memory.text)));
      // A related memory costs a little. One that says nearly the same costs more than any relevance can win back.
      const s = c.score - 0.15 * repeat - 2.4 * Math.max(0, repeat - 0.5);
      if (s > bestScore) [best, bestScore] = [i, s];
    });
    picked.push(...pool.splice(best, 1));
  }
  return [...always, ...picked];
}

/** An existing memory that already says this, so a repeat strengthens it instead of piling up. */
export function sameAs(text: string, among: Memory[], vector?: number[] | null): Memory | null {
  if (!among.length) return null;
  const words = new Lexicon(among.map((m) => m.text));
  let best: { m: Memory; s: number } | null = null;
  for (const m of among) {
    const meaning = cosine(vector, m.vector) ?? 0;
    const s = Math.max(words.alike(text, m.text) / 0.82, meaning / 0.94);
    if (s >= 1 && (!best || s > best.s)) best = { m, s };
  }
  return best?.m ?? null;
}

// ---- novelty

export interface Known {
  id: string;
  type: Evidence['type'];
  label: string;
  text: string;
  vector?: number[] | null;
}
export interface Closest {
  type: Evidence['type'];
  id: string;
  label: string;
  /** 0 to 100. */
  alike: number;
  tooClose: boolean;
}
/** Where retold stories end and new ones begin, measured on the pairs in memory.test.ts. */
const TOO_CLOSE_WORDS = 0.29;
const TOO_CLOSE_MEANING = 0.9;
/** The nearest thing already made or studied. Measured, so a model cannot talk its way past it. */
export function closest(text: string, known: Known[], vector?: number[] | null): Closest | null {
  if (!known.length || !text.trim()) return null;
  const words = new Lexicon(known.map((k) => k.text));
  let best: (Closest & { rank: number }) | null = null;
  for (const k of known) {
    const w = words.alike(text, k.text);
    const v = cosine(vector, k.vector);
    const rank = Math.max(w / TOO_CLOSE_WORDS, v == null ? 0 : v / TOO_CLOSE_MEANING);
    if (!best || rank > best.rank)
      best = {
        type: k.type,
        id: k.id,
        label: k.label,
        alike: Math.round(100 * (v == null ? w : (w + v) / 2)),
        tooClose: rank >= 1,
        rank,
      };
  }
  const { rank: _, ...found } = best!;
  return found;
}

// ---- the nightly review

/** Something that happened since the last review and may be worth learning from. */
export interface MemoryEvent {
  id: string;
  text: string;
  evidence: Evidence;
}
const ids = z.preprocess((v) => (Array.isArray(v) ? v.map(String) : v == null ? [] : [String(v)]), z.array(z.string()));
const Change = z.object({
  action: z.enum(['add', 'merge', 'strengthen', 'weaken', 'retire']),
  kind: z.enum(REVIEWED_KINDS).optional().catch(undefined),
  text: z.string().trim().max(400).default('').catch(''),
  ids: ids.default([]),
  because: ids.default([]),
  why: z.string().trim().max(300).default('').catch(''),
});
export const MemoryReview = z.object({
  changes: z
    .preprocess((v) => (Array.isArray(v) ? v : []), z.array(z.unknown()))
    .transform((xs) =>
      xs.flatMap((x) => {
        const r = Change.safeParse(x);
        return r.success ? [r.data] : [];
      }),
    ),
});
export type MemoryReview = z.output<typeof MemoryReview>;

export type MemoryChange =
  | {
      action: 'add';
      kind: (typeof REVIEWED_KINDS)[number];
      text: string;
      evidence: Evidence[];
      strength: number;
      why: string;
    }
  | {
      action: 'merge';
      ids: number[];
      kind: MemoryKind;
      text: string;
      evidence: Evidence[];
      strength: number;
      why: string;
    }
  | { action: 'strengthen' | 'weaken'; id: number; evidence: Evidence[]; strength: number; why: string }
  | { action: 'retire'; id: number; why: string };

export const MOST_CHANGES_A_NIGHT = 8;
const together = (a: Evidence[], b: Evidence[]) => {
  const out = new Map([...a, ...b].map((e) => [`${e.type}:${e.id}`, e]));
  return [...out.values()].slice(-12);
};

/**
 * Turns a model's suggestions into changes that are safe to make. It may not touch rules, stories or pinned
 * memories, every new belief needs a source that exists, and each memory changes at most once a night.
 */
export function planReview(
  review: MemoryReview,
  memories: Memory[],
  events: MemoryEvent[],
  now = Date.now(),
): MemoryChange[] {
  const open = new Map(
    memories
      .filter((m) => (REVIEWED_KINDS as readonly MemoryKind[]).includes(m.kind) && !m.pinned)
      .map((m) => [String(m.id), m]),
  );
  const happened = new Map(events.map((e) => [e.id, e.evidence]));
  const touched = new Set<number>();
  const out: MemoryChange[] = [];
  const sources = (keys: string[]) => keys.flatMap((k) => happened.get(k) ?? []);
  const free = (key: string) => {
    const m = open.get(key.replace(/^m/i, ''));
    return m && !touched.has(m.id) ? m : undefined;
  };
  const confirm = (m: Memory, evidence: Evidence[], why: string) => {
    touched.add(m.id);
    out.push({
      action: 'strengthen',
      id: m.id,
      evidence: together(m.evidence, evidence),
      strength: stronger(strengthNow(m, now)),
      why,
    });
  };

  for (const c of review.changes) {
    if (out.length === MOST_CHANGES_A_NIGHT) break;
    const evidence = sources(c.because);
    if (c.action === 'add') {
      if (!c.kind || c.text.length < 8 || !evidence.length) continue;
      const already = sameAs(c.text, [...open.values()]);
      if (already) {
        if (!touched.has(already.id)) confirm(already, evidence, c.why);
        continue;
      }
      if (out.some((o) => o.action === 'add' && new Lexicon([o.text]).alike(o.text, c.text) > 0.8)) continue;
      out.push({
        action: 'add',
        kind: c.kind,
        text: c.text,
        evidence: together([], evidence),
        strength: startingStrength(evidence.length),
        why: c.why,
      });
    } else if (c.action === 'merge') {
      const parts = [...new Set(c.ids)].flatMap((k) => free(k) ?? []);
      if (parts.length < 2 || c.text.length < 8 || parts.some((p) => p.kind !== parts[0]!.kind)) continue;
      for (const p of parts) touched.add(p.id);
      const strength = stronger(Math.max(...parts.map((p) => strengthNow(p, now))));
      out.push({
        action: 'merge',
        ids: parts.map((p) => p.id),
        kind: parts[0]!.kind,
        text: c.text,
        evidence: together(
          parts.flatMap((p) => p.evidence),
          evidence,
        ),
        strength,
        why: c.why,
      });
    } else {
      const m = free(c.ids[0] ?? '');
      if (!m) continue;
      if (c.action === 'retire') {
        if (!c.why) continue;
        touched.add(m.id);
        out.push({ action: 'retire', id: m.id, why: c.why });
      } else if (evidence.length) {
        if (c.action === 'strengthen') confirm(m, evidence, c.why);
        else {
          touched.add(m.id);
          out.push({
            action: 'weaken',
            id: m.id,
            evidence: together(m.evidence, evidence),
            strength: weaker(strengthNow(m, now)),
            why: c.why,
          });
        }
      }
    }
  }
  return out;
}

// ---- the map

export interface MapNode {
  id: string;
  type: MemoryKind | 'item' | 'video' | 'find' | 'comment';
  label: string;
  size: number;
}
export interface MapLink {
  from: string;
  to: string;
}
export interface Placed extends MapNode {
  x: number;
  y: number;
}
/**
 * Places linked things near each other. Starts from a fixed spiral, so the same memories always give the
 * same map. Coordinates run from 0 to 1 in both directions.
 */
export function placeMap(nodes: MapNode[], links: MapLink[], ticks = 220): Placed[] {
  const n = nodes.length;
  if (!n) return [];
  const at = new Map(nodes.map((node, i) => [node.id, i]));
  const x = nodes.map((_, i) => Math.sqrt((i + 0.5) / n) * Math.cos(i * 2.399963));
  const y = nodes.map((_, i) => Math.sqrt((i + 0.5) / n) * Math.sin(i * 2.399963));
  const wires = links.flatMap((l) => {
    const [a, b] = [at.get(l.from), at.get(l.to)];
    return a == null || b == null || a === b ? [] : [[a, b] as const];
  });
  const room = 1.1 / Math.sqrt(n);
  for (let t = 0; t < ticks; t++) {
    const heat = 0.09 * (1 - t / ticks) ** 1.5 + 0.0015;
    const fx = new Float64Array(n);
    const fy = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const [dx, dy] = [x[i]! - x[j]!, y[i]! - y[j]!];
        const d2 = dx * dx + dy * dy + 0.0004;
        const push = (room * room) / d2;
        fx[i]! += dx * push;
        fy[i]! += dy * push;
        fx[j]! -= dx * push;
        fy[j]! -= dy * push;
      }
      fx[i]! -= x[i]! * 0.35;
      fy[i]! -= y[i]! * 0.35;
    }
    for (const [a, b] of wires) {
      const [dx, dy] = [x[a]! - x[b]!, y[a]! - y[b]!];
      const pull = Math.sqrt(dx * dx + dy * dy) / room;
      fx[a]! -= dx * pull * 0.5;
      fy[a]! -= dy * pull * 0.5;
      fx[b]! += dx * pull * 0.5;
      fy[b]! += dy * pull * 0.5;
    }
    for (let i = 0; i < n; i++) {
      const size = Math.hypot(fx[i]!, fy[i]!) || 1;
      const step = Math.min(size, heat);
      x[i]! += (fx[i]! / size) * step;
      y[i]! += (fy[i]! / size) * step;
    }
  }
  const box = (v: number[]) => [Math.min(...v), Math.max(...v)] as const;
  const [[left, right], [top, bottom]] = [box(x), box(y)];
  return nodes.map((node, i) => ({
    ...node,
    x: right - left < 1e-6 ? 0.5 : (x[i]! - left) / (right - left),
    y: bottom - top < 1e-6 ? 0.5 : (y[i]! - top) / (bottom - top),
  }));
}

/** A script being written again must not be told that its own story was already told. */
export const withoutStoryOf = <T extends { kind: string; evidence: { type: string; id: string }[] }>(
  memories: T[],
  itemId?: number,
): T[] =>
  memories.filter((m) => m.kind !== 'story' || !m.evidence.some((e) => e.type === 'item' && e.id === String(itemId)));
