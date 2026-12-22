import { db } from './db.ts';

/** The newest file in db/migrations. A unit test keeps the two in step. */
export const NEWEST_MIGRATION = '0002_workflow_and_memory.sql';

let ready = false;
/**
 * Whether the database is new enough for this code. `behind` keeps a new version from going online until its
 * migration has run. A database that does not answer says nothing about its version, so that is `unknown`.
 */
export async function schemaState(): Promise<'ready' | 'behind' | 'unknown'> {
  if (ready) return 'ready';
  try {
    const [row] = await db()<
      { found: boolean }[]
    >`select exists (select 1 from migrations where name = ${NEWEST_MIGRATION}) as found`;
    ready = row?.found ?? false;
    return ready ? 'ready' : 'behind';
  } catch (e) {
    // Jobs wait while this goes on, so it must not go on silently. A missing grant looks just like a sleeping database.
    console.error('cannot read the schema version:', e instanceof Error ? e.message : e);
    return 'unknown';
  }
}
