import { type ModelInfo, newestFlash } from '@nightcrew/core';

/** Runs in the visitor's browser with their own key. Nothing here touches our server. */
const API = 'https://generativelanguage.googleapis.com/v1beta';
const KEY = 'studio-gemini-key';
export const readKey = () => {
  try {
    return localStorage.getItem(KEY) ?? '';
  } catch {
    return '';
  }
};
export function saveKey(k: string) {
  try {
    if (k) localStorage.setItem(KEY, k);
    else localStorage.removeItem(KEY);
  } catch {
    throw new Error('This browser does not allow saving. Private windows often block it.');
  }
}

async function call<T>(key: string, path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    let res: Response;
    try {
      res = await fetch(`${API}/${path}`, {
        method: body ? 'POST' : 'GET',
        headers: { 'x-goog-api-key': key, ...(body ? { 'Content-Type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined,
        signal,
        referrerPolicy: 'no-referrer',
      });
    } catch (e) {
      if (signal?.aborted) throw e;
      throw new Error('Could not reach Gemini. Check your connection and try again.');
    }
    if (res.ok) return (await res.json()) as T;
    const text = await res.text();
    if (res.status >= 500 && attempt < 3) {
      await new Promise((r) => setTimeout(r, 2500 * attempt));
      signal?.throwIfAborted();
      continue;
    }
    if (res.status === 429)
      throw new Error('Your free Gemini allowance is used up for now. The pack below still works in any chat app.');
    if (/API key/i.test(text) && res.status < 404)
      throw new Error('Gemini did not accept this key. Check it under API key.');
    let message = text.slice(0, 160);
    try {
      message = (JSON.parse(text) as { error?: { message?: string } }).error?.message ?? message;
    } catch {
      /* keep the text */
    }
    throw new Error(`Gemini refused the request (${res.status}): ${message.slice(0, 200)}`);
  }
}

let model: { key: string; name: string } | undefined;
export async function findModel(key: string, signal?: AbortSignal): Promise<string> {
  if (model?.key === key) return model.name;
  const { models = [] } = await call<{ models?: ModelInfo[] }>(key, 'models?pageSize=1000', undefined, signal);
  const name = newestFlash(models);
  if (!name) throw new Error('This key has no Gemini Flash model available.');
  model = { key, name };
  return name;
}

interface Reply {
  candidates?: {
    content?: { parts?: { text?: string; thought?: boolean }[] };
    finishReason?: string;
    groundingMetadata?: { groundingChunks?: { web?: { uri?: string; title?: string } }[] };
  }[];
  promptFeedback?: { blockReason?: string };
}
export async function ask(
  key: string,
  prompt: string,
  o: { images?: string[]; search?: boolean; signal?: AbortSignal } = {},
): Promise<{ text: string; sources: string[] }> {
  const parts = [
    ...(o.images ?? []).map((d) => ({
      inlineData: { mimeType: d.slice(5, d.indexOf(';')), data: d.slice(d.indexOf(',') + 1) },
    })),
    { text: prompt },
  ];
  const r = await call<Reply>(
    key,
    `models/${await findModel(key, o.signal)}:generateContent`,
    {
      contents: [{ role: 'user', parts }],
      // Search and forced JSON cannot be combined, so research answers in plain text.
      ...(o.search
        ? { tools: [{ googleSearch: {} }] }
        : { generationConfig: { responseMimeType: 'application/json' } }),
    },
    o.signal,
  );
  const c = r.candidates?.[0];
  const text = (c?.content?.parts ?? [])
    .filter((p) => !p.thought)
    .map((p) => p.text ?? '')
    .join('');
  if (!text)
    throw new Error(`Gemini gave no answer (${c?.finishReason ?? r.promptFeedback?.blockReason ?? 'unknown reason'}).`);
  return {
    text,
    sources: [
      ...new Set((c?.groundingMetadata?.groundingChunks ?? []).flatMap((g) => (g.web?.title ? [g.web.title] : []))),
    ],
  };
}
