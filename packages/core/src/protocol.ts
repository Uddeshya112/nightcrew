import { z } from 'zod';

/** What the web app and the PC companion say to each other. Both sides validate with these. */
export const CompanionInfo = z.object({
  version: z.string().max(20),
  platform: z.string().max(40),
  claude: z.boolean(),
  /** The local model Ollama has on this PC, if any. Older companions do not say. */
  local: z.string().max(100).nullish(),
  ffmpeg: z.boolean(),
  whisper: z.boolean(),
  gpu: z.string().max(100).nullable(),
  footage: z.array(z.object({ name: z.string().max(300), mb: z.number(), srt: z.boolean() })).max(200),
});
export type CompanionInfo = z.output<typeof CompanionInfo>;

const Words = z.tuple([z.number(), z.number(), z.string()]);
export const SegmentShape = z.object({ start: z.number(), end: z.number(), text: z.string(), words: z.array(Words) });

/** The files of one video, written into its own folder on the PC. Names are checked again there. */
export const FolderFiles = z
  .array(z.object({ name: z.string().min(1).max(80), text: z.string().max(400_000) }))
  .min(1)
  .max(20);

export const TASKS = {
  think: {
    payload: z.object({ system: z.string(), prompt: z.string(), with: z.enum(['claude', 'local']).default('claude') }),
    result: z.object({ text: z.string().max(400_000) }),
  },
  transcribe: {
    payload: z.object({ file: z.string(), language: z.string() }),
    result: z.object({ segments: z.array(SegmentShape) }),
  },
  render: {
    payload: z.object({
      itemId: z.number(),
      file: z.string(),
      from: z.number(),
      to: z.number(),
      frame: z.enum(['blur', 'crop']),
      captions: z.string(),
    }),
    result: z.object({ path: z.string().max(1000), seconds: z.number() }),
  },
  folder: {
    payload: z.object({ name: z.string().min(1).max(80), files: FolderFiles }),
    result: z.object({ path: z.string().max(1000) }),
  },
} as const;
export type TaskKind = keyof typeof TASKS;
export type TaskPayload<K extends TaskKind> = z.output<(typeof TASKS)[K]['payload']>;
export type TaskResult<K extends TaskKind> = z.output<(typeof TASKS)[K]['result']>;

export const TaskReport = z.object({
  taskId: z.number(),
  ok: z.boolean(),
  result: z.unknown().optional(),
  error: z.string().max(2000).optional(),
});
export const PairRequest = z.object({ code: z.string().min(8).max(20), name: z.string().min(1).max(80) });
export const PREVIEW_MAX_BYTES = 6_000_000;
