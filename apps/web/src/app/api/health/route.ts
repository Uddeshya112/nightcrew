import { schemaState } from '@/server/schema.ts';

export const dynamic = 'force-dynamic';

/** Render keeps the previous version online until this answers 200. */
export async function GET() {
  const database = await schemaState();
  return Response.json(
    { ok: database !== 'behind', database, commit: process.env.RENDER_GIT_COMMIT?.slice(0, 7) ?? 'local' },
    { status: database === 'behind' ? 503 : 200 },
  );
}
