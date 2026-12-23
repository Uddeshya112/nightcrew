import { z } from 'zod';
import { extractJson, UnreadableReply } from './parse.ts';

/** Models drift on types ("5" for 5, null for ""). Accept what is clearly meant, reject the rest. */
const text = z.preprocess((v) => (v == null ? '' : typeof v === 'number' ? String(v) : v), z.string()).default('');
const needed = z.preprocess((v) => (typeof v === 'number' ? String(v) : v), z.string().trim().min(1));
const number = z.preprocess((v) => (typeof v === 'string' ? Number.parseFloat(v) : v), z.number());
/** Keeps the valid entries of a list instead of failing the whole reply over one bad entry. */
const list = <T extends z.ZodType>(item: T, max = 200) =>
  z.preprocess(
    (v) => (Array.isArray(v) ? v : []),
    z.array(z.unknown()).transform((xs) =>
      xs
        .flatMap((x) => {
          const r = item.safeParse(x);
          return r.success ? [r.data as z.output<T>] : [];
        })
        .slice(0, max),
    ),
  );

export const DropNotes = z.object({
  drops: list(z.object({ at: number, scene: text, why: needed, fix: text })),
});
export const StudyNotes = z.object({
  hook: needed,
  structure: text,
  style: text,
  why: text,
  demand: text,
  avoid: text,
});
export type StudyNotes = z.output<typeof StudyNotes>;

export const Idea = z.object({
  kind: z.preprocess((v) => (v === 'short' ? 'short' : 'long'), z.enum(['short', 'long'])),
  title: needed,
  story: needed,
  hook: text,
  why: text,
  from: list(z.string()),
  minutes: number.catch(0),
  score: number.catch(0),
  forecast: z.object({ low: number, high: number }).nullable().catch(null).default(null),
  used: list(z.string(), 20),
  /** The story's fingerprint, in English, so a later story can be compared with it. */
  dna: z
    .object({ setting: text, lead: text, names: list(z.string(), 8), conflict: text, twist: text, opening: text })
    .optional()
    .catch(undefined),
});
export type Idea = z.output<typeof Idea>;
export const Report = z.object({
  headline: needed,
  fell: text,
  leave: text,
  fix: text,
  topics: list(z.object({ topic: needed, why: text }), 4),
  ideas: list(Idea, 3),
});
export type Report = z.output<typeof Report>;

/** Which new ideas are an old story in new words. */
export const Judgement = z.object({ reject: list(z.object({ n: number, why: needed })) });
export const Scene = z.object({
  label: text,
  voice: needed,
  visual: text,
  sound: text,
  /** How to speak the lines: tone, pace, pauses. Scripts written earlier have none. */
  delivery: z.string().optional().catch(undefined),
});
export type Scene = z.output<typeof Scene>;
export const Beat = z.object({ what: needed });
export type Beat = z.output<typeof Beat>;
export const Outline = z.object({
  beats: list(Beat, 60).refine((b) => b.length > 0, 'no beats'),
  characters: list(z.object({ name: needed, look: text }), 20),
  twist: text,
});

export const Script = z.object({
  title: text,
  scenes: list(Scene).refine((s) => s.length > 0, 'no scenes'),
  characters: list(z.object({ name: needed, look: text }), 20),
  twist: text,
  used: list(z.string(), 20),
});
export type Script = z.output<typeof Script>;

export const Package = z.object({
  titles: list(needed, 3).refine((t) => t.length > 0, 'no titles'),
  description: text,
  tags: list(z.string(), 40),
  thumbnails: list(z.object({ text, idea: text, prompt: needed }), 3),
  pinned: text,
});
export type Package = z.output<typeof Package>;

export const CHECKS = {
  hook: 'Hook grips early',
  pace: 'Pace holds',
  twist: 'Twist is earned',
  original: 'Story is original',
  template: 'Not mass-made',
  title_true: 'Title is honest',
  safe: 'Advertiser safe',
} as const;
export const Verdict = z.object({
  checks: list(z.object({ name: z.enum(Object.keys(CHECKS) as [keyof typeof CHECKS]), ok: z.boolean(), note: text })),
  verdict: text,
  /** One sentence that identifies the story, kept so a later one can be compared with it. */
  story: text,
});

export const ClipPicks = z.object({
  clips: list(
    z.object({
      start: number,
      end: number,
      hook: text,
      title: needed,
      description: text,
      tags: list(z.string(), 20),
      why: text,
    }),
  ),
});
export type ClipPick = z.output<typeof ClipPicks>['clips'][number];

export const Replies = z.object({ replies: list(z.object({ n: number, reply: text })) });
/** An answer from the crew, what it rests on, and at most one thing the owner can do about it with a tap. */
export const Answer = z.object({
  answer: needed,
  sources: list(z.string(), 8),
  offer: z
    .object({
      do: z.enum(['add_idea', 'remember']),
      text: needed,
      title: text,
      kind: z.enum(['long', 'short']).catch('long'),
    })
    .nullable()
    .catch(null)
    .default(null),
});
export type Answer = z.output<typeof Answer>;
export const Suggestions = z.object({ channels: list(z.object({ handle: needed, why: text }), 15) });

/** Reads a model reply as the given shape. */
export function readReply<T extends z.ZodType>(schema: T, reply: string): z.output<T> {
  const r = schema.safeParse(extractJson(reply));
  if (!r.success)
    throw new UnreadableReply(
      `The AI reply was missing something (${r.error.issues[0]?.path.join('.') || 'shape'}). Try again.`,
    );
  return r.data;
}
