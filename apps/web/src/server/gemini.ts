import { readReply, SYSTEM } from '@nightcrew/core';
import type { z } from 'zod';
import { env } from './env.ts';
import { LimitReached, UserError } from './errors.ts';
import { secret } from './settings.ts';

interface GenerateReply {
  candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] }; finishReason?: string }[];
  promptFeedback?: { blockReason?: string };
}
class ModelGone extends Error {}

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
      if (attempt < 3) continue;
      throw new UserError('Could not reach Gemini. Try again in a few minutes.');
    }
    if (res.ok) return (await res.json()) as T;
    const text = await res.text();
    if (res.status >= 500 && attempt < 3) {
      await new Promise((r) => setTimeout(r, 4000 * attempt));
      continue;
    }
    if (res.status === 429) throw new LimitReached('Gemini’s free allowance is used up for now. It comes back within a day.');
    if (/API key/i.test(text) && res.status < 404) throw new LimitReached('The Gemini API key is not accepted. Enter it again in Settings.');
    if (res.status === 404) throw new ModelGone(text);
    let message = text.slice(0, 200);
    try {
      message = (JSON.parse(text) as { error?: { message?: string } }).error?.message ?? message;
    } catch { /* not JSON, keep the text */ }
    throw new UserError(`Gemini refused the request (${res.status}): ${message.slice(0, 250)}`);
  }
}

let model: string | undefined;
/** The newest stable Flash model this key can use, so the app keeps working as models are retired. */
export async function currentModel(fresh = false): Promise<string> {
  if (model && !fresh) return model;
  const { models = [] } = await call<{ models?: { name: string; supportedGenerationMethods?: string[] }[] }>('models?pageSize=1000');
  const flash = models.flatMap((m) => {
    const v = /^models\/(gemini-(\d+)(?:\.(\d+))?-flash)$/.exec(m.name);
    return v && m.supportedGenerationMethods?.includes('generateContent') ? [{ name: v[1]!, major: Number(v[2]), minor: Number(v[3] ?? 0) }] : [];
  }).sort((a, b) => b.major - a.major || b.minor - a.minor);
  if (!flash[0]) throw new LimitReached('This Gemini key has no Flash model available.');
  return (model = flash[0].name);
}

export async function gemini(prompt: string, videoUrl?: string): Promise<string> {
  const body = {
    systemInstruction: { parts: [{ text: SYSTEM }] },
    contents: [{ role: 'user', parts: [...(videoUrl ? [{ fileData: { fileUri: videoUrl } }] : []), { text: prompt }] }],
    generationConfig: { responseMimeType: 'application/json', ...(videoUrl && { mediaResolution: 'MEDIA_RESOLUTION_LOW' }) },
  };
  let r: GenerateReply;
  try {
    r = await call<GenerateReply>(`models/${await currentModel()}:generateContent`, body);
  } catch (e) {
    if (!(e instanceof ModelGone)) throw e;
    r = await call<GenerateReply>(`models/${await currentModel(true)}:generateContent`, body);
  }
  const c = r.candidates?.[0];
  const text = (c?.content?.parts ?? []).filter((p) => !p.thought).map((p) => p.text ?? '').join('');
  if (!text) throw new UserError(`Gemini gave no answer (${c?.finishReason ?? r.promptFeedback?.blockReason ?? 'unknown reason'}).`);
  return text;
}

/** Gemini watches a public YouTube video from its address. Nothing is downloaded. */
export async function watch<T extends z.ZodType>(videoId: string, prompt: string, schema: T): Promise<z.output<T>> {
  return readReply(schema, await gemini(prompt, `https://www.youtube.com/watch?v=${videoId}`));
}
