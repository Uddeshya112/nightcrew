// Applies db/migrations in order, once each. Usage: DATABASE_URL=... npm run migrate
import { readdir, readFile } from 'node:fs/promises';
import postgres from 'postgres';

const url = process.env.MIGRATE_DATABASE_URL ?? process.env.DATABASE_URL;
if (!url) throw new Error('Set DATABASE_URL to the owner connection string of your database.');
const sql = postgres(url, { max: 1, onnotice: () => {} });
const dir = new URL('../db/migrations/', import.meta.url);

await sql`create schema if not exists nightcrew`;
await sql`create table if not exists nightcrew.migrations (name text primary key, at timestamptz not null default now())`;
const done = new Set((await sql`select name from nightcrew.migrations`).map((r) => r.name));
for (const name of (await readdir(dir)).filter((f) => f.endsWith('.sql')).sort()) {
  if (done.has(name)) continue;
  const body = await readFile(new URL(name, dir), 'utf8');
  await sql.begin(async (tx) => {
    await tx.unsafe(body);
    await tx`insert into nightcrew.migrations (name) values (${name})`;
  });
  console.log('applied', name);
}
await sql.end();
