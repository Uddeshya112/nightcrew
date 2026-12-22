import postgres from 'postgres';
import { env } from './env.ts';

const store = globalThis as unknown as { nightcrewSql?: postgres.Sql<{ bigint: number }> };

function connect() {
  return postgres(env().DATABASE_URL, {
    max: 8,
    idle_timeout: 60,
    connect_timeout: 20,
    prepare: false, // works through Supabase's pooler in either mode
    types: { bigint: { to: 20, from: [20], parse: Number, serialize: String } },
    connection: { application_name: 'nightcrew', search_path: 'nightcrew' },
  });
}

/** One pool for the process, created on first use and kept across hot reloads. */
export function db() {
  store.nightcrewSql ??= connect();
  return store.nightcrewSql;
}

/** jsonb parameter. The driver's own type is stricter than plain data objects allow. */
export const json = (v: unknown) => db().json(v as postgres.JSONValue);
