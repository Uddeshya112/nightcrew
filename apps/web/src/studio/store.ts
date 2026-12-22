import type { Brief, StudioResult } from '@nightcrew/core/studio';
import { type DBSchema, type IDBPDatabase, openDB } from 'idb';

export interface Project {
  id: string;
  createdAt: number;
  updatedAt: number;
  brief: Brief;
  agents: string[];
  pack: string;
  result: StudioResult;
  screenshots: string[];
  audit?: string;
  status: 'draft' | 'approved';
}
export interface BrainRule {
  id: string;
  text: string;
  source: 'you' | 'rejection';
  at: number;
}
interface Schema extends DBSchema {
  projects: { key: string; value: Project };
  brain: { key: string; value: BrainRule };
  rules: { key: string; value: { id: string; rules: string[] } };
  settings: { key: string; value: unknown };
}
const STORES = ['projects', 'brain', 'rules', 'settings'] as const;

let opened: Promise<IDBPDatabase<Schema>> | undefined;
export const store = () =>
  (opened ??= openDB<Schema>('nightcrew-studio', 1, {
    upgrade(db) {
      db.createObjectStore('projects', { keyPath: 'id' });
      db.createObjectStore('brain', { keyPath: 'id' });
      db.createObjectStore('rules', { keyPath: 'id' });
      db.createObjectStore('settings');
    },
  }).catch((e) => {
    opened = undefined;
    throw e;
  }));

export async function loadAll() {
  const db = await store();
  const [projects, brain, rules, enabled] = await Promise.all([
    db.getAll('projects'),
    db.getAll('brain'),
    db.getAll('rules'),
    db.get('settings', 'enabled'),
  ]);
  return {
    projects: projects.sort((a, b) => b.updatedAt - a.updatedAt),
    brain: brain.sort((a, b) => b.at - a.at),
    rules: Object.fromEntries(rules.map((r) => [r.id, r.rules])) as Record<string, string[]>,
    enabled: Array.isArray(enabled) ? (enabled as string[]) : null,
  };
}
export type Saved = Awaited<ReturnType<typeof loadAll>>;

const MARK = 'nightcrew-studio-backup';
/** The API key is left out on purpose: a backup file gets shared more easily than anyone expects. */
export const backup = (s: Saved) =>
  JSON.stringify({ kind: MARK, version: 1, madeAt: new Date().toISOString(), ...s }, null, 1);
export async function restore(text: string): Promise<number> {
  let b: Partial<Saved> & { kind?: string };
  try {
    b = JSON.parse(text);
  } catch {
    throw new Error('This file is not a Studio backup.');
  }
  if (b?.kind !== MARK) throw new Error('This file is not a Studio backup.');
  const words = (v: unknown): v is string => typeof v === 'string';
  const projects = (Array.isArray(b.projects) ? b.projects : [])
    .filter(
      (p) => words(p?.id) && words(p.pack) && p.brief && Array.isArray(p.result?.beats) && Array.isArray(p.agents),
    )
    // Pictures from a file someone else made must still be pictures.
    .map((p) => ({
      ...p,
      screenshots: (Array.isArray(p.screenshots) ? p.screenshots : []).filter(
        (x) => words(x) && x.startsWith('data:image/'),
      ),
    }));
  const brain = (Array.isArray(b.brain) ? b.brain : []).filter((x) => words(x?.id) && words(x.text));
  const rules = Object.entries(b.rules ?? {}).filter(([, r]) => Array.isArray(r) && r.every(words));
  const db = await store();
  const tx = db.transaction(STORES, 'readwrite');
  for (const p of projects) void tx.objectStore('projects').put(p);
  for (const x of brain) void tx.objectStore('brain').put(x);
  for (const [id, r] of rules) void tx.objectStore('rules').put({ id, rules: r });
  if (Array.isArray(b.enabled) && b.enabled.every(words)) void tx.objectStore('settings').put(b.enabled, 'enabled');
  await tx.done;
  return projects.length + brain.length + rules.length;
}

export function download(name: string, data: BlobPart, type = 'text/plain;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([data], { type }));
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
export const fileName = (s: string) =>
  s
    .replace(/[^\p{L}\p{M}\p{N} _-]/gu, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 60) || 'project';

/** Shrinks a screenshot so it is quick to send and small to keep. */
export async function readImage(file: File): Promise<string> {
  const img = await createImageBitmap(file).catch(() => {
    throw new Error(`${file.name} is not a picture this browser can read.`);
  });
  const k = Math.min(1, 1600 / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * k);
  c.height = Math.round(img.height * k);
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(img, 0, 0, c.width, c.height);
  img.close();
  return c.toDataURL('image/jpeg', 0.86);
}
