import {
  allowanceReturns,
  embeddingModel,
  flashModels,
  type ModelInfo,
  readBusy,
  readReply,
  SYSTEM,
  shortVector,
  watchModels,
} from '@nightcrew/core';
import type { z } from 'zod';
import { db } from './db.ts';
import { env } from './env.ts';
import { LimitReached, UserError } from './errors.ts';
import { secret } from './settings.ts';

interface GenerateReply {
  candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] }; finishReason?: string }[];
  promptFeedback?: { blockReason?: string };
  usageMetadata?: { totalTokenCount?: number };
}
/** This model cannot answer now, but another one may. */
class TryAnother extends Error {
  constructor(readonly why: 'gone' | 'spent' | 'busy') {
    super(why);
  }
}
const PATIENCE = 3;
const pause = (seconds: number) => new Promise((r) => setTimeout(r, seconds * 1000));

async function call<T>(path: string, body?: unknown): Promise<T> {
  const key = await secret('gemini_key');
  if (!key) throw new LimitReached('Add your Gemini API key in Settings.');
  for (let attempt = 1; ; attempt++) {
    let res: Response;
    try {
      res = await fetch(`${env().GEMINI_API}/${path}`, {
        method: body ? 'POST' : 'GET',
        headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(400_000),
        cache: 'no-store',
      });
    } catch {
      if (attempt < PATIENCE) continue;
      throw new UserError('Could not reach Gemini. Trying again in a few minutes.', 'offline');
    }
    if (res.ok) return (await res.json()) as T;
    const text = await res.text();
    if (res.status === 429) {
      const busy = readBusy(text);
      if (busy.kind === 'day') throw new TryAnother('spent');
      if (attempt >= PATIENCE) throw new TryAnother('busy');
      await pause(busy.seconds);
      continue;
    }
    if (res.status >= 500) {
      if (attempt >= PATIENCE) throw new TryAnother('busy');
      await pause(4 * attempt);
      continue;
    }
    if (/API key/i.test(text) && res.status < 404)
      throw new LimitReached('The Gemini API key is not accepted. Enter it again in Settings.');
    if (res.status === 404) throw new TryAnother('gone');
    let message = text.slice(0, 200);
    try {
      message = (JSON.parse(text) as { error?: { message?: string } }).error?.message ?? message;
    } catch {
      /* not JSON, keep the text */
    }
    throw new UserError(`Gemini refused the request (${res.status}): ${message.slice(0, 250)}`);
  }
}

interface Choice {
  write: string[];
  watch: string[];
  embed: string | undefined;
  at: number;
}
let choice: Choice | undefined;
/** The models this key can use, looked up twice a day so the app keeps working as models come and go. */
export async function models(fresh = false): Promise<Choice> {
  if (choice && !fresh && Date.now() - choice.at < 12 * 3_600_000) return choice;
  const { models: found = [] } = await call<{ models?: ModelInfo[] }>('models?pageSize=1000');
  const write = flashModels(found);
  if (!write.length) throw new LimitReached('This Gemini key has no Flash model available.');
  choice = { write, watch: watchModels(found), embed: embeddingModel(found), at: Date.now() };
  return choice;
}
export const forgetModels = () => {
  choice = undefined;
};

const pacificDay = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' }).format(new Date());
async function count(model: string, tokens: number, spent = false): Promise<void> {
  await db()`insert into usage (day, model, calls, tokens, spent) values (${pacificDay()}, ${model}, ${spent ? 0 : 1}, ${tokens}, ${spent})
    on conflict (day, model) do update set calls = usage.calls + excluded.calls, tokens = usage.tokens + excluded.tokens, spent = usage.spent or excluded.spent`;
}
async function spentToday(): Promise<Set<string>> {
  return new Set(
    (await db()<{ model: string }[]>`select model from usage where day = ${pacificDay()} and spent`).map(
      (r) => r.model,
    ),
  );
}

const clockIn = (date: Date, timeZone = 'Asia/Kolkata') =>
  new Intl.DateTimeFormat('en', { timeZone, hour: 'numeric', minute: '2-digit' }).format(date);

export async function gemini(prompt: string, videoUrl?: string, use: 'write' | 'watch' = 'write'): Promise<string> {
  const body = {
    systemInstruction: { parts: [{ text: SYSTEM }] },
    contents: [{ role: 'user', parts: [...(videoUrl ? [{ fileData: { fileUri: videoUrl } }] : []), { text: prompt }] }],
    generationConfig: {
      responseMimeType: 'application/json',
      ...(videoUrl && { mediaResolution: 'MEDIA_RESOLUTION_LOW' }),
    },
  };
  const spent = await spentToday();
  let busy = false;
  for (const model of (await models())[use]) {
    if (spent.has(model)) continue;
    let r: GenerateReply;
    try {
      r = await call<GenerateReply>(`models/${model}:generateContent`, body);
    } catch (e) {
      if (!(e instanceof TryAnother)) throw e;
      if (e.why === 'spent') await count(model, 0, true);
      if (e.why === 'gone') forgetModels();
      if (e.why === 'busy') busy = true;
      continue;
    }
    await count(model, r.usageMetadata?.totalTokenCount ?? 0);
    const c = r.candidates?.[0];
    const text = (c?.content?.parts ?? [])
      .filter((p) => !p.thought)
      .map((p) => p.text ?? '')
      .join('');
    if (!text)
      throw new UserError(
        `Gemini gave no answer (${c?.finishReason ?? r.promptFeedback?.blockReason ?? 'unknown reason'}).`,
      );
    return text;
  }
  if (busy) throw new UserError('Gemini is too busy right now. Trying again in a few minutes.', 'offline');
  const until = allowanceReturns();
  throw new LimitReached(
    `Today’s free Gemini allowance is used up. It comes back at ${clockIn(until)} Indian time.`,
    'gemini',
    until,
  );
}

/** Gemini watches a public YouTube video from its address. Nothing is downloaded. */
export async function watch<T extends z.ZodType>(
  videoId: string,
  prompt: string,
  schema: T,
  use?: 'watch',
): Promise<z.output<T>> {
  return readReply(schema, await gemini(prompt, `https://www.youtube.com/watch?v=${videoId}`, use));
}

export interface Vectors {
  model: string;
  of: number[][];
}
/**
 * Turns texts into numbers whose distance is their difference in meaning. The memory works without them,
 * by comparing words, so any trouble here is noted and never stops a job.
 */
export async function embed(texts: string[]): Promise<Vectors | null> {
  if (!texts.length) return null;
  try {
    if (!(await secret('gemini_key'))) return null;
    const model = (await models()).embed;
    if (!model) return null;
    const of: number[][] = [];
    for (let i = 0; i < texts.length; i += 50) {
      const requests = texts
        .slice(i, i + 50)
        .map((text) => ({ model: `models/${model}`, content: { parts: [{ text: text.slice(0, 4000) }] } }));
      const r = await call<{ embeddings?: { values: number[] }[] }>(`models/${model}:batchEmbedContents`, { requests });
      if (r.embeddings?.length !== requests.length) return null;
      of.push(...r.embeddings.map((e) => shortVector(e.values)));
    }
    await count(model, 0);
    return { model, of };
  } catch (e) {
    console.warn('embedding skipped:', e instanceof Error ? e.message : e);
    return null;
  }
}
