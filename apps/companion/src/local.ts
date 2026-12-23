/** A model running on this PC through Ollama. Free, with no allowance to run out. */
const OLLAMA = process.env.OLLAMA_URL ?? 'http://127.0.0.1:11434';

/** The model to write with: the one named in NIGHTCREW_MODEL, otherwise the biggest one installed. */
export async function localModel(): Promise<string | null> {
  try {
    const r = await fetch(`${OLLAMA}/api/tags`, { signal: AbortSignal.timeout(3000) });
    const { models } = (await r.json()) as { models?: { name: string; size: number }[] };
    // Ollama also lists embedding models, which cannot write, and cloud models, which are not on this PC.
    const usable = (models ?? []).filter((m) => !/embed|cloud/i.test(m.name)).sort((a, b) => b.size - a.size);
    const wanted = process.env.NIGHTCREW_MODEL;
    return (wanted ? usable.find((m) => m.name === wanted) : usable[0])?.name ?? null;
  } catch {
    return null;
  }
}

export async function askLocal(system: string, prompt: string): Promise<string> {
  const model = await localModel();
  if (!model) throw new Error('No local model on this PC. Install Ollama and download one.');
  const r = await fetch(`${OLLAMA}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: prompt },
      ],
      stream: false,
      format: 'json',
      // Ollama's default window is too small for a whole briefing and would silently cut it.
      options: { num_ctx: 16384 },
    }),
    signal: AbortSignal.timeout(14 * 60_000),
  });
  if (!r.ok) throw new Error(`The local model answered ${r.status}. ${(await r.text()).slice(0, 200)}`);
  return ((await r.json()) as { message?: { content?: string } }).message?.content ?? '';
}
