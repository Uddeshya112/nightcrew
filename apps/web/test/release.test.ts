import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { NEWEST_MIGRATION } from '../src/server/schema.ts';

const root = new URL('../../../', import.meta.url);
const read = (path: string) => readFileSync(new URL(path, root), 'utf8');

/** Things that live in two places because they have to, and must not drift apart. */
describe('a release', () => {
  it('waits for the newest migration', () => {
    const newest = readdirSync(new URL('db/migrations', root))
      .filter((f) => f.endsWith('.sql'))
      .sort()
      .at(-1);
    expect(NEWEST_MIGRATION).toBe(newest);
  });
  it('starts the shift at the same hour in the app and in the database', () => {
    const app = /dailyHour: (\d+)/.exec(read('apps/web/src/server/settings.ts'))?.[1];
    const database = /->>'dailyHour'\)::int, (\d+)\)/.exec(read('db/migrations/0002_workflow_and_memory.sql'))?.[1];
    expect(app).toBe(database);
  });
  it('has one version everywhere', () => {
    const { version } = JSON.parse(read('package.json')) as { version: string };
    for (const p of ['packages/core', 'apps/web', 'apps/companion'])
      expect(JSON.parse(read(`${p}/package.json`)), p).toMatchObject({ version });
    expect(read('apps/companion/src/main.ts')).toContain(`const VERSION = '${version}'`);
  });
});
