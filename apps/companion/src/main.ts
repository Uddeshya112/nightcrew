import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { hostname, platform } from 'node:os';
import { dirname, join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { type CompanionInfo, TASKS, type TaskKind } from '@nightcrew/core';
import { askClaude } from './claude.ts';
import { askLocal, localModel } from './local.ts';
import { type Folders, listFootage, prepare, render, saveFolder, transcribe } from './media.ts';
import { python, run, which } from './tools.ts';

const VERSION = '2.0.0';
const HOME = process.env.NIGHTCREW_HOME ?? dirname(fileURLToPath(import.meta.url));
const CONFIG = join(HOME, 'companion.json');
interface Config {
  url: string;
  token: string;
}

const log = (s: string) => console.log(`${new Date().toLocaleTimeString()}  ${s}`);
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Asks for the desk's address and a one-time code, and keeps the token it gets back. */
async function pairUp(argv: string[]): Promise<Config> {
  let [url, code] = argv;
  if (!url || !code) {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    console.log('\nPair this PC with your desk. Open Settings on the desk and get a pairing code.\n');
    url ??= await rl.question('Desk address: ');
    code ??= await rl.question('Pairing code: ');
    rl.close();
  }
  const base = new URL(/^https?:/.test(url.trim()) ? url.trim() : `https://${url.trim()}`).origin;
  const local = ['localhost', '127.0.0.1'].includes(new URL(base).hostname);
  if (base.startsWith('http:') && !local) throw new Error('The desk address must start with https.');
  const r = await fetch(`${base}/api/companion/pair`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code: code.trim(), name: hostname().slice(0, 80) }),
  });
  const body = (await r.json()) as { token?: string; error?: string };
  if (!body.token) throw new Error(body.error ?? 'Pairing did not work.');
  const config = { url: base, token: body.token };
  await writeFile(CONFIG, JSON.stringify(config, null, 2), { mode: 0o600 });
  log('Paired');
  return config;
}

async function lookAround(): Promise<Omit<CompanionInfo, 'footage'>> {
  const py = await python();
  const smi = await which('nvidia-smi');
  const gpu = smi
    ? (await run(smi, ['--query-gpu=name', '--format=csv,noheader'], { timeoutMs: 10_000 }).catch(() => null))?.stdout
        .trim()
        .split('\n')[0]
    : null;
  return {
    version: VERSION,
    platform: { win32: 'Windows', darwin: 'macOS' }[platform() as string] ?? platform(),
    claude: Boolean(await which('claude')),
    local: await localModel(),
    ffmpeg: Boolean((await which('ffmpeg')) && (await which('ffprobe'))),
    whisper: py
      ? (await run(py[0]!, [...py.slice(1), '-c', 'import faster_whisper'], { timeoutMs: 60_000 })).code === 0
      : false,
    gpu: gpu || null,
  };
}

class Desk {
  constructor(private readonly config: Config) {}
  private headers = () => ({ Authorization: `Bearer ${this.config.token}` });
  async post<T>(path: string, body: unknown, timeoutMs = 60_000): Promise<T> {
    const r = await fetch(`${this.config.url}${path}`, {
      method: 'POST',
      headers: { ...this.headers(), 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (r.status === 401) throw new Unpaired();
    if (!r.ok) throw new Error(`The desk answered ${r.status}`);
    return (await r.json()) as T;
  }
  async preview(item: number, bytes: Buffer): Promise<void> {
    const r = await fetch(`${this.config.url}/api/companion/preview?item=${item}`, {
      method: 'PUT',
      headers: { ...this.headers(), 'Content-Type': 'video/mp4' },
      body: new Uint8Array(bytes),
      signal: AbortSignal.timeout(180_000),
    });
    if (!r.ok) throw new Error(`The preview was not accepted (${r.status})`);
  }
}
class Unpaired extends Error {}

async function work(kind: TaskKind, payload: unknown, f: Folders, desk: Desk): Promise<unknown> {
  switch (kind) {
    case 'think': {
      const p = TASKS.think.payload.parse(payload);
      log(p.with === 'local' ? 'The local model is writing' : 'Claude is writing');
      return { text: await (p.with === 'local' ? askLocal : askClaude)(p.system, p.prompt) };
    }
    case 'transcribe': {
      const p = TASKS.transcribe.payload.parse(payload);
      log(`Listening to ${p.file}`);
      return { segments: await transcribe(f, p, log) };
    }
    case 'render': {
      const p = TASKS.render.payload.parse(payload);
      log(`Rendering a Short from ${p.file}`);
      const { path, seconds, preview } = await render(f, p);
      await desk.preview(p.itemId, preview);
      return { path, seconds };
    }
    case 'folder': {
      const p = TASKS.folder.payload.parse(payload);
      log(`Saving the files of “${p.name}”`);
      return { path: await saveFolder(f, p) };
    }
  }
}

/** Sends a result, trying again for a few minutes so finished work survives a dropped connection. */
async function send(desk: Desk, report: unknown): Promise<void> {
  for (let i = 0; ; i++) {
    try {
      await desk.post('/api/companion/report', report);
      return;
    } catch (e) {
      if (e instanceof Unpaired || i >= 8) throw e;
      await pause(Math.min(60_000, 2000 * 2 ** i));
    }
  }
}

async function main() {
  const argv = process.argv.slice(2);
  const f = await prepare(HOME);
  const config =
    !argv.length && existsSync(CONFIG) ? (JSON.parse(await readFile(CONFIG, 'utf8')) as Config) : await pairUp(argv);
  const desk = new Desk(config);
  const about = await lookAround();
  log(
    `Claude Code ${about.claude ? 'ready' : 'missing'}, local model ${about.local ?? 'none'}, ffmpeg ${about.ffmpeg ? 'ready' : 'missing'}, speech to text ${about.whisper ? 'ready' : 'missing'}${about.gpu ? `, ${about.gpu}` : ''}`,
  );
  log(`On shift for ${config.url}. Keep this window open.`);

  for (let trouble = 0; ; ) {
    try {
      const { task } = await desk.post<{ task: { id: number; kind: TaskKind; payload: unknown } | null }>(
        '/api/companion/next',
        { ...about, footage: await listFootage(f) },
      );
      if (trouble) log('Connected again');
      trouble = 0;
      if (!task) continue;
      const alive = setInterval(() => void desk.post('/api/companion/report', {}).catch(() => {}), 25_000);
      let report: unknown;
      try {
        report = { taskId: task.id, ok: true, result: await work(task.kind, task.payload, f, desk) };
        log('Done');
      } catch (e) {
        const error = (e instanceof Error ? e.message : String(e)).slice(0, 2000);
        log(error);
        report = { taskId: task.id, ok: false, error };
      } finally {
        clearInterval(alive);
      }
      await send(desk, report);
    } catch (e) {
      if (e instanceof Unpaired)
        throw new Error(`This PC is no longer paired. Delete ${CONFIG} and start again to pair it.`);
      if (!trouble++) log('Cannot reach the desk. Trying again');
      await pause(Math.min(60_000, 3000 * trouble));
    }
  }
}

main().catch((e: unknown) => {
  console.error(`\n${e instanceof Error ? e.message : String(e)}\n`);
  process.exitCode = 1;
});
